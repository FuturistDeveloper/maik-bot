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
exports.ChangeUser1750276116119 = void 0;
class ChangeUser1750276116119 {
    constructor() {
        this.name = 'ChangeUser1750276116119';
    }
    up(queryRunner) {
        return __awaiter(this, void 0, void 0, function* () {
            yield queryRunner.query(`DROP INDEX "public"."IDX_1a1e4649fd31ea6ec6b025c7bf"`);
            yield queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT "UQ_758aa0795982b64fc9ee589c775"`);
            yield queryRunner.query(`ALTER TABLE "users" DROP COLUMN "whats_app_id"`);
            yield queryRunner.query(`ALTER TABLE "users" DROP COLUMN "telegram_topic_id"`);
            yield queryRunner.query(`ALTER TABLE "users" DROP COLUMN "telegram_topic_name"`);
            yield queryRunner.query(`ALTER TABLE "users" DROP COLUMN "telegram_welcome_message_id"`);
            yield queryRunner.query(`ALTER TABLE "users" DROP COLUMN "telegram_chat_id"`);
            yield queryRunner.query(`ALTER TABLE "users" ADD "admin_telegram_topic_id" integer`);
            yield queryRunner.query(`ALTER TABLE "users" ADD "admin_telegram_welcome_message_id" integer`);
            yield queryRunner.query(`ALTER TABLE "users" ADD "chat_id" character varying(255)`);
            yield queryRunner.query(`ALTER TABLE "users" ADD CONSTRAINT "UQ_f42ec8f1159e33141b84da1d922" UNIQUE ("chat_id")`);
            yield queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT "UQ_1a1e4649fd31ea6ec6b025c7bfc"`);
            yield queryRunner.query(`ALTER TABLE "users" DROP COLUMN "telegram_id"`);
            yield queryRunner.query(`ALTER TABLE "users" ADD "telegram_id" character varying(255)`);
            yield queryRunner.query(`ALTER TABLE "users" ADD CONSTRAINT "UQ_1a1e4649fd31ea6ec6b025c7bfc" UNIQUE ("telegram_id")`);
            yield queryRunner.query(`CREATE INDEX "IDX_f42ec8f1159e33141b84da1d92" ON "users" ("chat_id") `);
        });
    }
    down(queryRunner) {
        return __awaiter(this, void 0, void 0, function* () {
            yield queryRunner.query(`DROP INDEX "public"."IDX_f42ec8f1159e33141b84da1d92"`);
            yield queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT "UQ_1a1e4649fd31ea6ec6b025c7bfc"`);
            yield queryRunner.query(`ALTER TABLE "users" DROP COLUMN "telegram_id"`);
            yield queryRunner.query(`ALTER TABLE "users" ADD "telegram_id" character varying(70)`);
            yield queryRunner.query(`ALTER TABLE "users" ADD CONSTRAINT "UQ_1a1e4649fd31ea6ec6b025c7bfc" UNIQUE ("telegram_id")`);
            yield queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT "UQ_f42ec8f1159e33141b84da1d922"`);
            yield queryRunner.query(`ALTER TABLE "users" DROP COLUMN "chat_id"`);
            yield queryRunner.query(`ALTER TABLE "users" DROP COLUMN "admin_telegram_welcome_message_id"`);
            yield queryRunner.query(`ALTER TABLE "users" DROP COLUMN "admin_telegram_topic_id"`);
            yield queryRunner.query(`ALTER TABLE "users" ADD "telegram_chat_id" integer`);
            yield queryRunner.query(`ALTER TABLE "users" ADD "telegram_welcome_message_id" integer`);
            yield queryRunner.query(`ALTER TABLE "users" ADD "telegram_topic_name" character varying(255)`);
            yield queryRunner.query(`ALTER TABLE "users" ADD "telegram_topic_id" integer`);
            yield queryRunner.query(`ALTER TABLE "users" ADD "whats_app_id" character varying(255)`);
            yield queryRunner.query(`ALTER TABLE "users" ADD CONSTRAINT "UQ_758aa0795982b64fc9ee589c775" UNIQUE ("whats_app_id")`);
            yield queryRunner.query(`CREATE INDEX "IDX_1a1e4649fd31ea6ec6b025c7bf" ON "users" ("telegram_id") `);
        });
    }
}
exports.ChangeUser1750276116119 = ChangeUser1750276116119;
