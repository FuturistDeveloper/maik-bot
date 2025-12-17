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
exports.AddUserSchema1749649783926 = void 0;
class AddUserSchema1749649783926 {
    constructor() {
        this.name = 'AddUserSchema1749649783926';
    }
    up(queryRunner) {
        return __awaiter(this, void 0, void 0, function* () {
            yield queryRunner.query(`DROP INDEX "public"."IDX_53d8e45ffad2f1ecc76fd4696c"`);
            yield queryRunner.query(`DROP INDEX "public"."IDX_0ab62dcce5d85423ca8ada79d2"`);
            yield queryRunner.query(`ALTER TABLE "summaries" DROP CONSTRAINT "UQ_0ab62dcce5d85423ca8ada79d22"`);
            yield queryRunner.query(`ALTER TABLE "conversations" DROP COLUMN "platform"`);
            yield queryRunner.query(`ALTER TABLE "summaries" DROP COLUMN "platform"`);
            yield queryRunner.query(`ALTER TABLE "summaries" ADD CONSTRAINT "UQ_fe2a093c22a9a030f16ddcc2f5d" UNIQUE ("user_id")`);
            yield queryRunner.query(`CREATE INDEX "IDX_3a9ae579e61e81cc0e989afeb4" ON "conversations" ("user_id") `);
            yield queryRunner.query(`CREATE INDEX "IDX_fe2a093c22a9a030f16ddcc2f5" ON "summaries" ("user_id") `);
        });
    }
    down(queryRunner) {
        return __awaiter(this, void 0, void 0, function* () {
            yield queryRunner.query(`DROP INDEX "public"."IDX_fe2a093c22a9a030f16ddcc2f5"`);
            yield queryRunner.query(`DROP INDEX "public"."IDX_3a9ae579e61e81cc0e989afeb4"`);
            yield queryRunner.query(`ALTER TABLE "summaries" DROP CONSTRAINT "UQ_fe2a093c22a9a030f16ddcc2f5d"`);
            yield queryRunner.query(`ALTER TABLE "summaries" ADD "platform" character varying(100) NOT NULL`);
            yield queryRunner.query(`ALTER TABLE "conversations" ADD "platform" character varying(100) NOT NULL`);
            yield queryRunner.query(`ALTER TABLE "summaries" ADD CONSTRAINT "UQ_0ab62dcce5d85423ca8ada79d22" UNIQUE ("user_id", "platform")`);
            yield queryRunner.query(`CREATE INDEX "IDX_0ab62dcce5d85423ca8ada79d2" ON "summaries" ("user_id", "platform") `);
            yield queryRunner.query(`CREATE INDEX "IDX_53d8e45ffad2f1ecc76fd4696c" ON "conversations" ("user_id", "platform", "timestamp") `);
        });
    }
}
exports.AddUserSchema1749649783926 = AddUserSchema1749649783926;
