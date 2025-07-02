import {DataSource} from 'typeorm';
import {Conversation} from "@/modules/db/entities/Conversation";
import {Summary} from "@/modules/db/entities/Summary";
import * as dotenv from "dotenv";
import {User} from "@/modules/db/entities/User";
import {LoggerFactory} from "@/modules/logger/LoggerFactory";

dotenv.config();

const isDevelopment = process.env.NODE_ENV === 'development';

export const AppDataSource = new DataSource({
    type: 'postgres',
    host: process.env.PG_HOST,
    port: +(process.env.PG_PORT!),
    username: process.env.PG_USER,
    password: process.env.PG_PASSWORD,
    database: process.env.PG_DB,

    entities: isDevelopment
        ? [Conversation, Summary, User]
        : ['dist/src/modules/db/entities/*.js'],

    migrations: isDevelopment
        ? ['src/modules/db/migrations/*.ts']
        : ['dist/src/modules/db/migrations/*.js'],
    synchronize: false,
    logging: false,
});

export async function initDataSource(): Promise<void> {
    const logger = LoggerFactory.create("AppDataSource");
    try {
        await AppDataSource.initialize()
        logger.info("Подключение к бд успешно")
    } catch (error) {
        logger.error("Ошибка подключения к бд", error as Error);
        throw error;
    }
}