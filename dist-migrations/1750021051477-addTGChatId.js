"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AddTGChatId1750021051477 = void 0;
class AddTGChatId1750021051477 {
    constructor() {
        this.name = 'AddTGChatId1750021051477';
    }
    up(queryRunner) {
        return __awaiter(this, void 0, void 0, function* () {
            yield queryRunner.query(`ALTER TABLE "users" DROP COLUMN "telegram_welcome_message"`);
            yield queryRunner.query(`ALTER TABLE "users" ADD "telegram_welcome_message_id" integer`);
            yield queryRunner.query(`ALTER TABLE "users" ADD "telegram_chat_id" integer`);
        });
    }
    down(queryRunner) {
        return __awaiter(this, void 0, void 0, function* () {
            yield queryRunner.query(`ALTER TABLE "users" DROP COLUMN "telegram_chat_id"`);
            yield queryRunner.query(`ALTER TABLE "users" DROP COLUMN "telegram_welcome_message_id"`);
            yield queryRunner.query(`ALTER TABLE "users" ADD "telegram_welcome_message" integer`);
        });
    }
}
exports.AddTGChatId1750021051477 = AddTGChatId1750021051477;
