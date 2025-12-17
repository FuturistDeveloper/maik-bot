#!/bin/bash

# Скрипт для настройки Docker окружения

set -e

# Цвета для вывода
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}🐳 Настройка Docker окружения для Futurist AI Bot${NC}"

# Проверяем наличие Docker
if ! command -v docker &> /dev/null; then
    echo -e "${RED}❌ Docker не установлен. Установите Docker и попробуйте снова.${NC}"
    exit 1
fi

# Проверяем наличие Docker Compose
if ! command -v docker-compose &> /dev/null; then
    echo -e "${RED}❌ Docker Compose не установлен. Установите Docker Compose и попробуйте снова.${NC}"
    exit 1
fi

# Проверяем наличие .env файла
if [ ! -f ".env" ]; then
    echo -e "${YELLOW}⚠️  Файл .env не найден. Создаем из примера...${NC}"
    if [ -f "env.example" ]; then
        cp env.example .env
        echo -e "${GREEN}✅ Файл .env создан из env.example${NC}"
        echo -e "${YELLOW}📝 Не забудьте отредактировать .env файл с вашими настройками!${NC}"
    else
        echo -e "${RED}❌ Файл env.example не найден. Создайте .env файл вручную.${NC}"
        exit 1
    fi
fi

# Проверяем наличие PROJECT_PREFIX в .env
if ! grep -q "PROJECT_PREFIX" .env; then
    echo -e "${YELLOW}⚠️  PROJECT_PREFIX не найден в .env. Добавляем...${NC}"
    echo "PROJECT_PREFIX=futurist-ai" >> .env
fi

# Создаем необходимые директории
echo -e "${BLUE}📁 Создаем необходимые директории...${NC}"
mkdir -p whatsapp-session
mkdir -p logs

# Проверяем права доступа
echo -e "${BLUE}🔐 Настраиваем права доступа...${NC}"
chmod 755 whatsapp-session
chmod 755 logs

# Собираем образ
echo -e "${BLUE}🔨 Собираем Docker образ...${NC}"
docker-compose build

# Запускаем только инфраструктурные сервисы
echo -e "${BLUE}🚀 Запускаем инфраструктурные сервисы...${NC}"
docker-compose up -d postgres rabbitmq qdrant

# Ждем готовности сервисов
echo -e "${BLUE}⏳ Ждем готовности сервисов...${NC}"
sleep 10

# Проверяем статус сервисов
echo -e "${BLUE}📊 Проверяем статус сервисов...${NC}"
docker-compose ps

echo -e "${GREEN}✅ Docker окружение настроено!${NC}"
echo -e "${YELLOW}📋 Следующие шаги:${NC}"
echo -e "  1. Отредактируйте .env файл с вашими настройками"
echo -e "  2. Запустите приложение: ${GREEN}make up${NC} или ${GREEN}docker-compose up -d${NC}"
echo -e "  3. Проверьте логи: ${GREEN}make logs${NC} или ${GREEN}docker-compose logs -f${NC}"
echo -e "  4. Проверьте здоровье: ${GREEN}make health${NC}"
echo ""
echo -e "${BLUE}🔗 Полезные ссылки:${NC}"
echo -e "  - Admin API: http://localhost:3001/admin/health"
echo -e "  - Web API: http://localhost:3000"
echo -e "  - RabbitMQ Management: http://localhost:15672"
echo -e "  - Qdrant: http://localhost:6333"
echo ""
echo -e "${GREEN}🎉 Готово к работе!${NC}"
