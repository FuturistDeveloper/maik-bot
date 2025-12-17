import {IMemoryExtractor} from './interfaces/IMemoryExtractor';
import {IMemoryData} from './interfaces/IMemoryData';
import {BaseChatModel} from '@langchain/core/dist/language_models/chat_models';
import {HumanMessage, SystemMessage} from '@langchain/core/messages';
import {Logger} from '@/modules/logger/Logger';
import {LoggerFactory} from "@/modules/logger/LoggerFactory";

export class MemoryExtractor implements IMemoryExtractor {
    private logger: Logger;
    private model: BaseChatModel;

    constructor(model: BaseChatModel) {
        this.logger = LoggerFactory.create(this.constructor.name);
        this.model = model;
    }

    async extractMemories(
        messages: string[],
        userId: string,
        platform: string
    ): Promise<IMemoryData[]> {
        try {
            const conversationText = messages.join('\n');

            //todo: вынести в настройки
            const systemPrompt = `Ты - эксперт по извлечению ключевой информации из разговоров.
            
Твоя задача - найти и извлечь важные факты о пользователе из разговора.

ИЗВЛЕКАЙ ТОЛЬКО:
- Личную информацию (имя, возраст, профессия, хобби)
- Важные события (дни рождения, особые случаи)
- Контактную информацию
- Жалобы или особые требования
- Место жительсва

НЕ ИЗВЛЕКАЙ:
- Обычные вопросы о ценах
- Общие фразы вежливости
- Технические сообщения

Формат ответа: JSON массив объектов с полями:
{
  "fact": "конкретный факт о пользователе",
  "category": "personal|preferences|events|contact|complaints|medical",
  "importance": 1-10,
  "context": "контекст, в котором это было упомянуто"
}

Если важных фактов нет, верни пустой массив [].`;

            const response = await this.model.invoke([
                new SystemMessage(systemPrompt),
                new HumanMessage(`Разговор:\n${conversationText}`)
            ]);

            const content = response.content as string;

            try {
                let cleaned = content
                    .trim()
                    .replace(/^```json\s*/i, '')
                    .replace(/```$/i, '');
                const extractedFacts = JSON.parse(cleaned);

                if (!Array.isArray(extractedFacts)) {
                    this.logger.warn('Memory extraction returned non-array result');
                    return [];
                }

                //todo: вынести в настройки числа
                const memories: IMemoryData[] = extractedFacts
                    .filter(fact => fact.importance >= 5)
                    .map(fact => ({
                        userId,
                        platform,
                        content: fact.fact,
                        extractedAt: new Date(),
                        metadata: {
                            category: fact.category,
                            importance: fact.importance,
                            context: fact.context
                        }
                    }));

                this.logger.info(`Извлечено ${memories.length} воспоминаний для пользователя ${userId}`);
                return memories;

            } catch (parseError) {
                this.logger.error('Ошибка парсинга ответа извлечения памяти', parseError as Error);
                return [];
            }

        } catch (error) {
            this.logger.error('Ошибка извлечения воспоминаний', error as Error);
            return [];
        }
    }
}