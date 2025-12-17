#!/usr/bin/env ts-node

import * as fs from 'fs';
import {randomUUID} from 'crypto';
import {OpenAIEmbeddings} from '@langchain/openai';
import * as path from 'path';
import mammoth from "mammoth";
import * as dotenv from "dotenv";

interface ChunkData {
    content: string;
    metadata: Record<string, any>;
}

interface ParsedSection {
    content: string;
    tags: string[];
    index: number;
    type: string;
}

dotenv.config()

class SmartVectorizer {
    private embeddings: OpenAIEmbeddings;
    private readonly KNOWLEDGE_USER_ID = "__knowledge_base__";
    private readonly KNOWLEDGE_PLATFORM = "system";
    private qdrantUrl: string;
    private qdrantApiKey?: string;
    private collectionName: string;

    constructor() {
        this.qdrantUrl = process.env.QDRANT_URL!;
        this.qdrantApiKey = process.env.QDRANT_API_KEY;
        this.collectionName = process.env.QDRANT_COLLECTION_NAME || 'memories';

        this.embeddings = new OpenAIEmbeddings({
            openAIApiKey: process.env.OPENAI_API_EMBEDDING_KEY!,
            model: process.env.EMBEDDING_MODEL || 'text-embedding-3-small',
        });
    }

    async vectorizeDocument(
        filePath: string,
        databaseName: string,
        chunkSize: number = 5000,
        overlap: number = 50
    ): Promise<void> {
        try {
            console.log(`📄 Умная векторизация: ${filePath}`);
            console.log(`🗄️  База данных: ${databaseName}`);

            // Читаем файл
            const content = await this.readFile(filePath);
            console.log(`📊 Длина файла: ${content.length} символов`);

            if (!content.trim()) {
                console.log("❌ Файл пустой!");
                return;
            }

            // Определяем тип контента по имени базы данных или содержимому
            const contentType = this.detectContentType(databaseName, content);
            console.log(`🔍 Тип контента: ${contentType}`);

            let sections: ParsedSection[];

            // Парсим в зависимости от типа
            if (this.isStructuredContent(content)) {
                sections = this.parseStructuredContent(content, contentType);
                console.log(`🧩 Найдено структурированных секций: ${sections.length}`);
            } else {
                // Fallback к обычной разбивке по чанкам
                sections = this.parseRegularContent(content, chunkSize, overlap);
                console.log(`🧩 Создано обычных чанков: ${sections.length}`);
            }

            // Векторизуем каждую секцию
            for (let i = 0; i < sections.length; i++) {
                await this.vectorizeSection(sections[i], databaseName);
                console.log(`✅ Векторизована секция ${i + 1}/${sections.length}`);

                // Небольшая задержка
                await new Promise(resolve => setTimeout(resolve, 100));
            }

            console.log("🎉 Умная векторизация завершена успешно!");

        } catch (error) {
            console.error("❌ Ошибка векторизации:", error);
            throw error;
        }
    }

    async clearDatabase(databaseName: string): Promise<void> {
        try {
            console.log(`🗑️  Очистка базы данных: ${databaseName}`);

            const headers: Record<string, string> = {
                'Content-Type': 'application/json',
            };

            if (this.qdrantApiKey) {
                headers['Api-Key'] = this.qdrantApiKey;
            }

            // Ищем записи для удаления
            const searchResponse = await fetch(`${this.qdrantUrl}/collections/${this.collectionName}/points/scroll`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    filter: {
                        must: [
                            { key: 'userId', match: { value: this.KNOWLEDGE_USER_ID } },
                            { key: 'platform', match: { value: this.KNOWLEDGE_PLATFORM } },
                            { key: 'metadata.database', match: { value: databaseName } }
                        ]
                    },
                    limit: 1000,
                    with_payload: false,
                    with_vector: false
                })
            });

            if (!searchResponse.ok) {
                throw new Error(`Ошибка поиска записей: ${searchResponse.status}`);
            }

            const searchData = await searchResponse.json();
            const pointIds = searchData.result.points.map((point: any) => point.id);

            if (pointIds.length > 0) {
                console.log(`🎯 Найдено ${pointIds.length} записей для удаления`);

                // Удаляем записи
                const deleteResponse = await fetch(`${this.qdrantUrl}/collections/${this.collectionName}/points/delete`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        points: pointIds
                    })
                });

                if (!deleteResponse.ok) {
                    throw new Error(`Ошибка удаления записей: ${deleteResponse.status}`);
                }

                console.log("✅ Очистка завершена");
            } else {
                console.log("ℹ️  Записи для удаления не найдены");
            }

        } catch (error) {
            console.error("❌ Ошибка очистки базы данных:", error);
            throw error;
        }
    }

    async clearAllCollection(): Promise<void> {
        try {
            // Массив всех коллекций которые нужно очистить
            const collectionsToClean = [
                'memories',
                'cases',
                'dialogs',
                'rules'
            ];

            console.log(`🗑️  ПОЛНАЯ ОЧИСТКА ${collectionsToClean.length} коллекций`);
            console.log(`📋 Коллекции: ${collectionsToClean.join(', ')}`);
            console.log(`⚠️  Это удалит ВСЕ данные из всех коллекций!`);

            const headers: Record<string, string> = {
                'Content-Type': 'application/json',
            };

            if (this.qdrantApiKey) {
                headers['Api-Key'] = this.qdrantApiKey;
            }

            // Очищаем каждую коллекцию
            for (let collectionIndex = 0; collectionIndex < collectionsToClean.length; collectionIndex++) {
                const currentCollection = collectionsToClean[collectionIndex];
                console.log(`\n🔄 Очистка коллекции ${collectionIndex + 1}/${collectionsToClean.length}: ${currentCollection}`);

                try {
                    // Получаем все точки коллекции
                    const searchResponse = await fetch(`${this.qdrantUrl}/collections/${currentCollection}/points/scroll`, {
                        method: 'POST',
                        headers,
                        body: JSON.stringify({
                            limit: 10000,
                            with_payload: false,
                            with_vector: false
                        })
                    });

                    if (!searchResponse.ok) {
                        if (searchResponse.status === 404) {
                            console.log(`⚠️  Коллекция ${currentCollection} не существует - пропускаем`);
                            continue;
                        }
                        throw new Error(`Ошибка получения записей из ${currentCollection}: ${searchResponse.status}`);
                    }

                    const searchData = await searchResponse.json();
                    const pointIds = searchData.result.points.map((point: any) => point.id);

                    if (pointIds.length > 0) {
                        console.log(`🎯 Найдено ${pointIds.length} записей для удаления`);

                        // Удаляем все записи батчами
                        const batchSize = 1000;
                        for (let i = 0; i < pointIds.length; i += batchSize) {
                            const batch = pointIds.slice(i, i + batchSize);

                            const deleteResponse = await fetch(`${this.qdrantUrl}/collections/${currentCollection}/points/delete`, {
                                method: 'POST',
                                headers,
                                body: JSON.stringify({
                                    points: batch
                                })
                            });

                            if (!deleteResponse.ok) {
                                throw new Error(`Ошибка удаления батча из ${currentCollection}: ${deleteResponse.status}`);
                            }

                            console.log(`   ✅ Удален батч ${Math.floor(i/batchSize) + 1}/${Math.ceil(pointIds.length/batchSize)} (${batch.length} записей)`);
                        }

                        console.log(`✅ Коллекция ${currentCollection} очищена`);
                    } else {
                        console.log(`ℹ️  Коллекция ${currentCollection} уже пуста`);
                    }

                } catch (error) {
                    console.error(`❌ Ошибка очистки коллекции ${currentCollection}:`, error);
                    // Продолжаем с следующей коллекцией
                }
            }

            console.log("\n🎉 ПОЛНАЯ ОЧИСТКА ВСЕХ коллекций завершена");

        } catch (error) {
            console.error("❌ Критическая ошибка полной очистки:", error);
            throw error;
        }
    }

    async getStatistics(databaseName?: string): Promise<void> {
        try {
            const headers: Record<string, string> = {
                'Content-Type': 'application/json',
            };

            if (this.qdrantApiKey) {
                headers['Api-Key'] = this.qdrantApiKey;
            }

            let filter = {
                must: [
                    { key: 'userId', match: { value: this.KNOWLEDGE_USER_ID } },
                    { key: 'platform', match: { value: this.KNOWLEDGE_PLATFORM } }
                ]
            };

            if (databaseName) {
                filter.must.push({ key: 'metadata.database', match: { value: databaseName } });
            }

            const response = await fetch(`${this.qdrantUrl}/collections/${this.collectionName}/points/scroll`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    filter,
                    limit: 1000,
                    with_payload: true,
                    with_vector: false
                })
            });

            if (!response.ok) {
                throw new Error(`Ошибка получения статистики: ${response.status}`);
            }

            const data = await response.json();
            const records = data.result.points;

            console.log(`📊 Статистика ${databaseName ? `базы ${databaseName}` : 'всех баз'}:`);
            console.log(`📈 Всего записей: ${records.length}`);

            // Группировка по базам данных
            const dbStats: Record<string, number> = {};
            const typeStats: Record<string, number> = {};
            const tagStats: Record<string, number> = {};

            records.forEach((record: any) => {
                const db = record.payload.metadata?.database || 'unknown';
                const type = record.payload.metadata?.content_type || 'generic';
                const tags = record.payload.metadata?.tags || [];

                dbStats[db] = (dbStats[db] || 0) + 1;
                typeStats[type] = (typeStats[type] || 0) + 1;

                tags.forEach((tag: string) => {
                    tagStats[tag] = (tagStats[tag] || 0) + 1;
                });
            });

            // Статистика по базам
            Object.entries(dbStats).forEach(([db, count]) => {
                console.log(`   🗄️ ${db}: ${count} секций`);
            });

            // Статистика по типам контента
            if (Object.keys(typeStats).length > 1) {
                console.log(`\n📋 По типам контента:`);
                Object.entries(typeStats).forEach(([type, count]) => {
                    console.log(`   📝 ${type}: ${count} секций`);
                });
            }

            // Топ-10 тегов
            if (Object.keys(tagStats).length > 0) {
                console.log(`\n🏷️  Топ-10 тегов:`);
                Object.entries(tagStats)
                    .sort(([,a], [,b]) => b - a)
                    .slice(0, 10)
                    .forEach(([tag, count]) => {
                        console.log(`   #${tag}: ${count} упоминаний`);
                    });
            }

        } catch (error) {
            console.error("❌ Ошибка получения статистики:", error);
        }
    }

    private detectContentType(databaseName: string, content: string): string {
        // Определяем тип по имени базы данных
        if (databaseName.includes('product')) return 'products';
        if (databaseName.includes('dialog')) return 'dialogs';
        if (databaseName.includes('case')) return 'cases';
        if (databaseName.includes('rule')) return 'rules';

        // Определяем по ключевым словам в контенте
        if (content.includes('tags: продукт') || content.includes('tags: ии_ассистент')) {
            return 'products';
        }
        if (content.includes('tags: сценарий') || content.includes('Вопрос клиента (Intent)')) {
            return 'dialogs';
        }
        if (content.includes('tags: кейс') || content.includes('статус_')) {
            return 'cases';
        }

        return 'generic';
    }

    private isStructuredContent(content: string): boolean {
        // Проверяем наличие разделителей #
        const hashCount = (content.match(/^#$/gm) || []).length;
        const hasTagsPattern = content.includes('tags:');

        return hashCount > 2 || hasTagsPattern;
    }

    private parseStructuredContent(content: string, contentType: string): ParsedSection[] {
        const sections: ParsedSection[] = [];

        // Разбиваем по символу # (отдельная строка)
        const parts = content.split(/\n#\n/).filter(part => part.trim());

        parts.forEach((part, index) => {
            const trimmedPart = part.trim();
            if (trimmedPart.length < 50) return; // Пропускаем слишком короткие секции

            // Извлекаем теги из начала секции
            const tags = this.extractTags(trimmedPart);

            // Очищаем контент от строки с тегами
            const cleanContent = this.cleanContentFromTags(trimmedPart);

            // Определяем специфичные метаданные по типу
            const specificMetadata = this.getSpecificMetadata(cleanContent, contentType, index);

            sections.push({
                content: cleanContent,
                tags: tags,
                index: index + 1,
                type: contentType,
                ...specificMetadata
            });
        });

        return sections;
    }

    private parseRegularContent(content: string, chunkSize: number, overlap: number): ParsedSection[] {
        const sections: ParsedSection[] = [];
        const text = content.replace(/\r\n/g, '\n').trim();

        for (let start = 0; start < text.length; start += chunkSize - overlap) {
            const end = Math.min(start + chunkSize, text.length);
            const chunkContent = text.slice(start, end).trim();

            if (chunkContent.length > 50) {
                sections.push({
                    content: chunkContent,
                    tags: [],
                    index: sections.length + 1,
                    type: 'generic'
                });
            }

            if (end >= text.length) break;
        }

        return sections;
    }

    private extractTags(content: string): string[] {
        const tagMatch = content.match(/^tags:\s*(.+?)$/m);
        if (!tagMatch) return [];

        return tagMatch[1]
            .split(',')
            .map(tag => tag.trim())
            .filter(tag => tag.length > 0);
    }

    private cleanContentFromTags(content: string): string {
        // Удаляем строку с тегами
        return content
            .replace(/^tags:\s*.+$/m, '')
            .replace(/^#{1,3}\s*\*{0,2}.*?\*{0,2}$/m, '') // Удаляем заголовки с #
            .trim();
    }

    private getSpecificMetadata(content: string, contentType: string, index: number): Record<string, any> {
        const metadata: Record<string, any> = {};

        switch (contentType) {
            case 'products':
                // Извлекаем информацию о продуктах
                const intentMatch = content.match(/Вопрос клиента \(Intent\):\s*"([^"]+)"/);
                if (intentMatch) {
                    metadata.intent = intentMatch[1];
                    metadata.content_type = 'product_qa';
                }
                break;

            case 'dialogs':
                // Извлекаем информацию о диалогах
                const dialogIntentMatch = content.match(/Вопрос клиента \(Intent\):\s*"([^"]+)"/);
                if (dialogIntentMatch) {
                    metadata.client_question = dialogIntentMatch[1];
                    metadata.content_type = 'dialog_example';
                }

                const responseMatch = content.match(/Ответ \(для Майка\):\s*"?([^"]+)"?/);
                if (responseMatch) {
                    metadata.mike_response = responseMatch[1].substring(0, 100) + '...';
                }
                break;

            case 'cases':
                // Извлекаем информацию о кейсах
                const caseNumberMatch = content.match(/кейс_(\d+)/);
                if (caseNumberMatch) {
                    metadata.case_number = parseInt(caseNumberMatch[1]);
                }

                const statusMatch = content.match(/статус_(зеленый|желтый|красный)/);

                if (statusMatch) {
                    metadata.status = statusMatch[1];
                    metadata.status_emoji =
                        statusMatch[1] === 'зеленый' ? '🟢' :
                            statusMatch[1] === 'желтый' ? '🟡' : '🔴';
                }

                const industryTags = ['образование', 'недвижимость', 'бьюти', 'финтех', 'b2b'];
                const foundIndustry = industryTags.find(industry =>
                    content.toLowerCase().includes(industry.toLowerCase())
                );
                if (foundIndustry) {
                    metadata.industry = foundIndustry;
                }
                break;
        }

        return metadata;
    }

    private async vectorizeSection(section: ParsedSection, databaseName: string): Promise<void> {
        try {
            // Создаем embedding для основного контента
            const embedding = await this.embeddings.embedQuery(section.content);
            const id = randomUUID();

            // Формируем богатые метаданные
            const payload = {
                userId: this.KNOWLEDGE_USER_ID,
                platform: this.KNOWLEDGE_PLATFORM,
                content: section.content,
                extractedAt: new Date().toISOString(),
                metadata: {
                    ...section,
                    database: databaseName,
                    content_type: section.type,
                    section_index: section.index,
                    tags: section.tags,
                    tags_string: section.tags.join(', '), // Для удобного поиска
                    has_tags: section.tags.length > 0,
                    loaded_at: new Date().toISOString(),
                    content_length: section.content.length,
                 // Включаем все дополнительные поля из section
                }
            };

            // Отправляем в Qdrant
            const headers: Record<string, string> = {
                'Content-Type': 'application/json',
            };

            if (this.qdrantApiKey) {
                headers['Api-Key'] = this.qdrantApiKey;
            }

            const response = await fetch(`${this.qdrantUrl}/collections/${this.collectionName}/points`, {
                method: 'PUT',
                headers,
                body: JSON.stringify({
                    points: [{
                        id,
                        vector: embedding,
                        payload
                    }]
                })
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`Qdrant error: ${response.status} ${response.statusText} - ${errorText}`);
            }

        } catch (error) {
            console.error(`❌ Ошибка векторизации секции ${section.index}:`, error);
            throw error;
        }
    }

    private async readFile(filePath: string): Promise<string> {
        const ext = path.extname(filePath).toLowerCase();

        switch (ext) {
            case '.docx':
                const result = await mammoth.extractRawText({ path: filePath });
                return result.value;
            case '.txt':
            case '.md':
            default:
                return fs.readFileSync(filePath, 'utf-8');
        }
    }
}

// CLI интерфейс
async function main() {
    const args = process.argv.slice(2);

    if (args.length === 0) {
        console.log(`
🚀 Умный векторизатор документов с поддержкой структурированного контента

Использование:
  npm run vectorize <команда> [параметры]

Команды:
  load <db_name> <file_path> [chunk_size] [overlap]  - Загрузить файл
  clear <db_name>                                    - Очистить конкретную базу
  clear-all                                          - Очистить ВСЮ коллекцию
  stats [db_name]                                    - Показать статистику

Особенности:
  - Автоматически определяет структурированный контент (разделители #, теги)
  - Извлекает теги для улучшенного поиска
  - Специальные парсеры для products, dialogs, cases
  - Богатые метаданные для точного поиска

Параметры:
  chunk_size  - размер чанка для обычного контента (по умолчанию: 5000)
  overlap     - перекрытие для обычного контента (по умолчанию: 50)

Примеры:
  npm run vectorize load products ./public/products.docx
  npm run vectorize load dialogs ./public/dialogs.docx
  npm run vectorize load cases ./public/cases.docx
  npm run vectorize clear products
  npm run vectorize clear-all                        # ⚠️ Удалит ВСЕ данные!
  npm run vectorize stats
  npm run vectorize stats products
        `);
        process.exit(1);
    }

    const vectorizer = new SmartVectorizer();
    const command = args[0];

    try {
        switch (command) {
            case 'load':
                if (args.length < 3) {
                    console.error("❌ Необходимо указать название БД и путь к файлу");
                    process.exit(1);
                }

                const dbName = args[1];
                const filePath = args[2];
                const chunkSize = args[3] ? parseInt(args[3]) : 5000;
                const overlap = args[4] ? parseInt(args[4]) : 50;

                await vectorizer.vectorizeDocument(filePath, dbName, chunkSize, overlap);
                break;

            case 'clear':
                if (args.length < 2) {
                    console.error("❌ Необходимо указать название базы данных");
                    process.exit(1);
                }
                await vectorizer.clearDatabase(args[1]);
                break;

            case 'clear-all':
                if (args.length > 1) {
                    console.error("❌ Команда clear-all не принимает дополнительные параметры");
                    console.error("💡 Используйте: npm run vectorize clear-all");
                    console.error("💡 Для очистки конкретной базы: npm run vectorize clear <db_name>");
                    process.exit(1);
                }

                console.log("⚠️  ВНИМАНИЕ: Вы собираетесь удалить ВСЕ данные из коллекции!");
                console.log("⚠️  Это действие нельзя отменить!");

                await vectorizer.clearAllCollection();
                break;

            case 'stats':
                const dbNameForStats = args[1];
                await vectorizer.getStatistics(dbNameForStats);
                break;

            default:
                console.error(`❌ Неизвестная команда: ${command}`);
                process.exit(1);
        }

        console.log("🎉 Операция завершена успешно");

    } catch (error) {
        console.error("💥 Ошибка выполнения операции:", (error as Error).message);
        process.exit(1);
    }
}

if (require.main === module) {
    main().catch(console.error);
}

export { SmartVectorizer };