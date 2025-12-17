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
exports.AddTGWelcomeMessagw1750017835382 = void 0;
class AddTGWelcomeMessagw1750017835382 {
    constructor() {
        this.name = 'AddTGWelcomeMessagw1750017835382';
    }
    up(queryRunner) {
        return __awaiter(this, void 0, void 0, function* () {
            yield queryRunner.query(`ALTER TABLE "users" DROP COLUMN "tg_username"`);
            yield queryRunner.query(`ALTER TABLE "users" ADD "telegram_username" character varying(100)`);
            yield queryRunner.query(`ALTER TABLE "users" ADD "telegram_welcome_message" integer`);
        });
    }
    down(queryRunner) {
        return __awaiter(this, void 0, void 0, function* () {
            yield queryRunner.query(`ALTER TABLE "users" DROP COLUMN "telegram_welcome_message"`);
            yield queryRunner.query(`ALTER TABLE "users" DROP COLUMN "telegram_username"`);
            yield queryRunner.query(`ALTER TABLE "users" ADD "tg_username" character varying(100)`);
        });
    }
}
exports.AddTGWelcomeMessagw1750017835382 = AddTGWelcomeMessagw1750017835382;
