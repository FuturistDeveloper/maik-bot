import {QdrantMemoryStorage} from "@/modules/memory/QdrantMemoryStorage";
import {EnvConfigManager} from "@/modules/config/EnvConfigManager";
import {EnhancedState} from "@/modules/lang-graph/GraphController";

/**
 * Простая функция поиска в векторной базе знаний
 * @returns Promise<string> - отформатированный ответ
 * @param context
 * @param params
 */
export async function search_knowledge_base(
    context: EnhancedState,
    params: {
        query: string,
        databaseName: string
    }
    ): Promise<string> {
    try {
        const envConfigManager = new EnvConfigManager()
        const qdrantStorage = new QdrantMemoryStorage(envConfigManager.getQdrantConfig());


        const results = await qdrantStorage.search(
            params.query,
            "__knowledge_base__", // специальный userId для базы знаний
            "system",             // платформа
            10                     // лимит результатов
        );

        // Фильтруем по нужной базе данных
        const filteredResults = results.filter(result => {
            console.log("🔍 Найденная запись:", {
                database: result.metadata?.database,
                content: result.content.substring(0, 100)
            });
            return result.metadata?.database === params.databaseName;
        });

        if (filteredResults.length === 0) {
            return `Ничего не найдено в базе ${params.databaseName} по запросу "${params.query}"`;
        }

        // Форматируем ответ
        let response = `Результаты из базы ${params.databaseName}:\n\n`;

        filteredResults.forEach((result, index) => {
            response += `${index + 1}. ${result.content}\n\n`;
        });

        return response;

    } catch (error) {
        return `Ошибка поиска: ${(error as Error).message}`;
    }
}