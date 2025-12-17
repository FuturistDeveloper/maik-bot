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
exports.InitialSchema1749224726213 = void 0;
class InitialSchema1749224726213 {
    constructor() {
        this.name = 'InitialSchema1749224726213';
    }
    up(queryRunner) {
        return __awaiter(this, void 0, void 0, function* () {
            yield queryRunner.query(`CREATE TABLE "conversations" ("id" SERIAL NOT NULL, "user_id" character varying(255) NOT NULL, "platform" character varying(100) NOT NULL, "message_type" character varying(20) NOT NULL, "content" text NOT NULL, "timestamp" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "metadata" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_ee34f4f7ced4ec8681f26bf04ef" PRIMARY KEY ("id"))`);
            yield queryRunner.query(`CREATE INDEX "IDX_53d8e45ffad2f1ecc76fd4696c" ON "conversations" ("user_id", "platform", "timestamp") `);
            yield queryRunner.query(`CREATE TABLE "summaries" ("id" SERIAL NOT NULL, "user_id" character varying(255) NOT NULL, "platform" character varying(100) NOT NULL, "summary" text NOT NULL, "message_count" integer NOT NULL DEFAULT '0', "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_0ab62dcce5d85423ca8ada79d22" UNIQUE ("user_id", "platform"), CONSTRAINT "PK_448e2a87db98ce2a6ee8946f392" PRIMARY KEY ("id"))`);
            yield queryRunner.query(`CREATE INDEX "IDX_0ab62dcce5d85423ca8ada79d2" ON "summaries" ("user_id", "platform") `);
        });
    }
    down(queryRunner) {
        return __awaiter(this, void 0, void 0, function* () {
            yield queryRunner.query(`DROP INDEX "public"."IDX_0ab62dcce5d85423ca8ada79d2"`);
            yield queryRunner.query(`DROP TABLE "summaries"`);
            yield queryRunner.query(`DROP INDEX "public"."IDX_53d8e45ffad2f1ecc76fd4696c"`);
            yield queryRunner.query(`DROP TABLE "conversations"`);
        });
    }
}
exports.InitialSchema1749224726213 = InitialSchema1749224726213;
