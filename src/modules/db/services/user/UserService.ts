import {FindManyOptions, FindOptionsWhere, Repository} from 'typeorm';
import {User} from "@/modules/db/entities/User";
import {AppDataSource} from "@/modules/db/AppDataSource";
import {IMessage} from "@/modules/message/interfaces/IMessage";

export interface CreateUserDto {
    platform: string;
    chatId?: string;
    firstName?: string;
    lastName?: string;
    middleName?: string;
    adminTelegramWelcomeMessageId?: number;
    telegramUsername?: string;
    username?: string;
    phoneNumber?: string;
    adminTelegramTopicId?: number;
    isOperatorHandle?: boolean;
    metadata?: Record<string, any>;
}

export interface UpdateUserDto {
    firstName?: string;
    lastName?: string;
    middleName?: string;
    adminTelegramWelcomeMessageId?: number;
    chatId?: number;
    username?: string;
    phoneNumber?: string;
    telegramUsername?: string;
    adminTelegramTopicId?: number;
    isOperatorHandle?: boolean;
    metadata?: Record<string, any>;
}

export interface UserFilters {
    platform?: string;
    chatId?: string;
    username?: string;
    firstName?: string;
    lastName?: string;
    phoneNumber?: string;
    isOperatorHandle?: boolean;
}

export interface PaginationOptions {
    page?: number;
    limit?: number;
    sortBy?: keyof User;
    sortOrder?: 'ASC' | 'DESC';
}

export class UserService {

    private userRepository: Repository<User>

    constructor() {
        this.userRepository = AppDataSource.getRepository(User);
    }

    async createUser(userData: CreateUserDto): Promise<User> {
        console.log("create", userData)
        const user = this.userRepository.create(userData);
        return await this.userRepository.save(user);
    }

    async findUser(
        userData: Partial<CreateUserDto> & { id?: number }
    ): Promise<User | null> {
        const identifierFields = [
            userData.id && {id: userData.id},
            userData.chatId && {chatId: userData.chatId},
            userData.chatId && {chatId: userData.chatId},
            userData.adminTelegramTopicId && {adminTelegramTopicId: userData.adminTelegramTopicId},
            userData.phoneNumber && {phoneNumber: userData.phoneNumber}
        ].filter(Boolean);

        for (const identifier of identifierFields) {
            if (identifier) {
                const user = await this.userRepository.findOne({
                    where: {
                        ...identifier,
                        platform: userData.platform
                    }
                });

                if (user) {
                    return user;
                }
            }
        }

        return null
    }

    async getUserById(id: number): Promise<User | null> {
        return await this.userRepository.findOne({
            where: {id}
        });
    }

    async getUserByPhoneNumber(phoneNumber: string): Promise<User | null> {
        return await this.userRepository.findOne({
            where: {phoneNumber}
        });
    }

    async getUsers(
        filters: UserFilters = {},
        pagination: PaginationOptions = {}
    ): Promise<{ users: User[]; total: number; page: number; totalPages: number }> {
        const {
            page = 1,
            limit = 10,
            sortBy = 'createdAt',
            sortOrder = 'DESC'
        } = pagination;

        const where: FindOptionsWhere<User> = {};

        if (filters.platform) where.platform = filters.platform;
        if (filters.chatId) where.chatId = filters.chatId;
        if (filters.username) where.username = filters.username;
        if (filters.firstName) where.firstName = filters.firstName;
        if (filters.lastName) where.lastName = filters.lastName;
        if (filters.phoneNumber) where.phoneNumber = filters.phoneNumber;
        if (filters.isOperatorHandle !== undefined) where.isOperatorHandle = filters.isOperatorHandle;

        const options: FindManyOptions<User> = {
            where,
            order: {[sortBy]: sortOrder},
            skip: (page - 1) * limit,
            take: limit
        };

        const [users, total] = await this.userRepository.findAndCount(options);

        return {
            users,
            total,
            page,
            totalPages: Math.ceil(total / limit)
        };
    }

    async getOperatorHandledUsers(): Promise<User[]> {
        return await this.userRepository.find({
            where: {isOperatorHandle: true},
            order: {updatedAt: 'DESC'}
        });
    }

    async updateUser(id: number, updateData: UpdateUserDto): Promise<User> {
        const user = await this.getUserById(id);
        if (!user) {
            throw new Error(`User with id ${id} not found`);
        }

        Object.assign(user, updateData);
        return await this.userRepository.save(user);
    }

    async toggleOperatorHandle(id: number): Promise<User | null> {
        const user = await this.getUserById(id);
        if (!user) {
            return null;
        }

        user.isOperatorHandle = !user.isOperatorHandle;
        return await this.userRepository.save(user);
    }

    async setOperatorHandle(id: number, isOperatorHandle: boolean): Promise<User | null> {
        return await this.updateUser(id, {isOperatorHandle});
    }

    async updateUserMetadata(id: number, metadata: Record<string, any>): Promise<User | null> {
        const user = await this.getUserById(id);
        if (!user) {
            return null;
        }

        user.metadata = {...user.metadata, ...metadata};
        return await this.userRepository.save(user);
    }

    async userExists(id: number): Promise<boolean> {
        const count = await this.userRepository.count({where: {id}});
        return count > 0;
    }

    createUserDtoFromMessage(message: IMessage): CreateUserDto {
        const baseDto: CreateUserDto = {
            platform: message.platform,
            metadata: message.metadata || {}
        };

        switch (message.platform.toLowerCase()) {
            case 'telegram':
                return {
                    ...baseDto,
                    chatId: message.chatId,
                    telegramUsername: message.metadata?.userName,
                };

            case 'whatsapp':
                return {
                    ...baseDto,
                    chatId: message.userId,
                    phoneNumber: message.userId
                };

            case 'web':
                return {
                    ...baseDto,
                    chatId: message.chatId,
                };

            default:
                return baseDto;
        }
    }

    async deleteUser(id: number): Promise<boolean> {
        const result = await this.userRepository.delete(id);
        return result.affected != undefined && result.affected > 0;
    }
}