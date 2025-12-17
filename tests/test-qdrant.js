"use strict";
// import 'dotenv/config';
// import {QdrantMemoryStorage} from "@/modules/memory/QdrantMemoryStorage";
//
// async function testQdrantSearch() {
//     try {
//         const storage = new QdrantMemoryStorage(
//             process.env.OPENAI_API_KEY!,
//             process.env.QDRANT_URL!,
//             process.env.QDRANT_API_KEY
//         );
//
//         await storage.initialize();
//         console.log('✅ Qdrant инициализирован');
//
//         // Проверяем все записи пользователя
//         await storage.debugUserMemories('console-user', 'console');
//
//         // Тестируем разные запросы
//         const queries = [
//             'где я живу',
//             'место жительства',
//             'Владивосток',
//             'город',
//             'адрес',
//             'живу'
//         ];
//
//         for (const query of queries) {
//             console.log(`\n🔍 Тестируем запрос: "${query}"`);
//             const results = await storage.search(query, 'console-user', 5, 'console');
//
//             if (results.length > 0) {
//                 console.log(`✅ Найдено ${results.length} результатов:`);
//                 results.forEach((result: any, index: number) => {
//                     console.log(`  ${index + 1}. "${result.content}" (score: ${result.similarity})`);
//                 });
//             } else {
//                 console.log('❌ Ничего не найдено');
//             }
//         }
//
//         // Тестируем с более низким порогом
//         console.log('\n🔍 Тестируем с порогом 0.1:');
//         const lowThresholdResults = await storage.search('где я живу', 'console-user', 10, 'console',);
//         console.log(`Результатов с низким порогом: ${lowThresholdResults.length}`);
//
//     } catch (error) {
//         console.error('❌ Ошибка теста:', error);
//     }
// }
//
// testQdrantSearch();
