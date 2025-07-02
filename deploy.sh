#!/bin/bash

# Конфигурация
SERVER_USER="root"
SERVER_HOST="193.233.233.217"
SERVER_PATH="/root/futurist-ai-agent"
APP_NAME="futurist-ai-agent"

# Цвета для вывода
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}🚀 Начинаем деплой приложения...${NC}"

# 1. Проверка, что .env файл существует
if [ ! -f ".env" ]; then
    echo -e "${RED}❌ Файл .env не найден!${NC}"
    exit 1
fi

# 2. Сборка проекта локально
echo -e "${YELLOW}📦 Собираем проект...${NC}"
npm run build

if [ ! -d "dist" ]; then
    echo -e "${RED}❌ Ошибка сборки! Папка dist не найдена.${NC}"
    exit 1
fi

# 3. Создание папки на сервере
echo -e "${YELLOW}📁 Создаем папку на сервере...${NC}"
ssh $SERVER_USER@$SERVER_HOST "mkdir -p $SERVER_PATH"

# 4. Копирование файлов на сервер
echo -e "${YELLOW}📤 Копируем файлы на сервер...${NC}"

# Копируем собранное приложение
scp -r ./dist $SERVER_USER@$SERVER_HOST:$SERVER_PATH/

ssh $SERVER_USER@$SERVER_HOST "rm -rf $SERVER_PATH/rabbitmq && mkdir -p $SERVER_PATH/rabbitmq"

scp ./rabbitmq/rabbitmq.conf $SERVER_USER@$SERVER_HOST:$SERVER_PATH/rabbitmq/
scp ./rabbitmq/enabled_plugins $SERVER_USER@$SERVER_HOST:$SERVER_PATH/rabbitmq/

scp -r ./package-lock.json $SERVER_USER@$SERVER_HOST:$SERVER_PATH/

scp -r ./package.json $SERVER_USER@$SERVER_HOST:$SERVER_PATH/
# Копируем package.json
scp ./docker-compose.yml $SERVER_USER@$SERVER_HOST:$SERVER_PATH/

scp ./ai-config.yaml $SERVER_USER@$SERVER_HOST:$SERVER_PATH/

scp ./tsconfig.json npm install --save-dev tsc-alias $SERVER_USER@$SERVER_HOST:$SERVER_PATH/

# Копируем .env файл
scp ./.env $SERVER_USER@$SERVER_HOST:$SERVER_PATH/

echo -e "${GREEN}✅ Файлы скопированы${NC}"

# 5. Установка зависимостей и запуск на сервере
echo -e "${YELLOW}🔧 Устанавливаем зависимости и запускаем приложение...${NC}"

ssh $SERVER_USER@$SERVER_HOST << 'ENDSSH'
cd $SERVER_PATH

# Устанавливаем только production зависимости
echo "📦 Установка зависимостей..."
npm install --only=production

docker-compose up -d

npm run typeorm migration:run -- -d src/modules/db/AppDataSource.ts


# Останавливаем приложение если оно уже запущено
echo "🛑 Останавливаем предыдущую версию..."
pm2 delete $APP_NAME 2>/dev/null || true

# Запускаем новую версию
echo "▶️ Запускаем приложение..."
pm2 start ./dist/index.js --name $APP_NAME

# Сохраняем конфигурацию PM2
pm2 save

echo "✅ Приложение запущено!"
echo "📊 Статус:"
pm2 status
ENDSSH

# Замена переменных в SSH команде
ssh $SERVER_USER@$SERVER_HOST "
cd $SERVER_PATH

echo '📦 Установка зависимостей...'
npm install --only=production

echo '🛑 Останавливаем предыдущую версию...'
pm2 delete $APP_NAME 2>/dev/null || true

echo '▶️ Запускаем приложение...'
pm2 start ./dist/index.js --name $APP_NAME

pm2 save

echo '✅ Приложение запущено!'
echo '📊 Статус:'
pm2 status
"

echo -e "${GREEN}🎉 Деплой завершен успешно!${NC}"
echo -e "${YELLOW}📋 Полезные команды:${NC}"
echo -e "  Логи: ssh $SERVER_USER@$SERVER_HOST 'pm2 logs $APP_NAME'"
echo -e "  Статус: ssh $SERVER_USER@$SERVER_HOST 'pm2 status'"
echo -e "  Перезапуск: ssh $SERVER_USER@$SERVER_HOST 'pm2 restart $APP_NAME'