# Makefile для управления Docker контейнерами

# Переменные
PROJECT_PREFIX ?= futurist-ai
COMPOSE_FILE ?= docker-compose.yml
COMPOSE_DEV_FILE ?= docker-compose.dev.yml

# Цвета для вывода
GREEN = \033[0;32m
YELLOW = \033[1;33m
RED = \033[0;31m
NC = \033[0m # No Color

.PHONY: help build up down restart logs clean dev dev-up dev-down dev-logs

# Помощь
help: ## Показать справку
	@echo "$(GREEN)Доступные команды:$(NC)"
	@awk 'BEGIN {FS = ":.*?## "} /^[a-zA-Z_-]+:.*?## / {printf "  $(YELLOW)%-15s$(NC) %s\n", $$1, $$2}' $(MAKEFILE_LIST)

# Production команды
build: ## Собрать Docker образ
	@echo "$(GREEN)🔨 Собираем Docker образ...$(NC)"
	docker-compose -f $(COMPOSE_FILE) build

up: ## Запустить все сервисы
	@echo "$(GREEN)🚀 Запускаем все сервисы...$(NC)"
	docker-compose -f $(COMPOSE_FILE) up -d

down: ## Остановить все сервисы
	@echo "$(RED)🛑 Останавливаем все сервисы...$(NC)"
	docker-compose -f $(COMPOSE_FILE) down

restart: ## Перезапустить все сервисы
	@echo "$(YELLOW)🔄 Перезапускаем все сервисы...$(NC)"
	docker-compose -f $(COMPOSE_FILE) restart

logs: ## Показать логи всех сервисов
	docker-compose -f $(COMPOSE_FILE) logs -f

logs-app: ## Показать логи приложения
	docker-compose -f $(COMPOSE_FILE) logs -f app

status: ## Показать статус сервисов
	@echo "$(GREEN)📊 Статус сервисов:$(NC)"
	docker-compose -f $(COMPOSE_FILE) ps

# Development команды
dev-build: ## Собрать Docker образ для разработки
	@echo "$(GREEN)🔨 Собираем Docker образ для разработки...$(NC)"
	docker-compose -f $(COMPOSE_DEV_FILE) build

dev-up: ## Запустить сервисы для разработки
	@echo "$(GREEN)🚀 Запускаем сервисы для разработки...$(NC)"
	docker-compose -f $(COMPOSE_DEV_FILE) up -d

dev-down: ## Остановить сервисы разработки
	@echo "$(RED)🛑 Останавливаем сервисы разработки...$(NC)"
	docker-compose -f $(COMPOSE_DEV_FILE) down

dev-restart: ## Перезапустить сервисы разработки
	@echo "$(YELLOW)🔄 Перезапускаем сервисы разработки...$(NC)"
	docker-compose -f $(COMPOSE_DEV_FILE) restart

dev-logs: ## Показать логи разработки
	docker-compose -f $(COMPOSE_DEV_FILE) logs -f

dev-logs-app: ## Показать логи приложения в разработке
	docker-compose -f $(COMPOSE_DEV_FILE) logs -f app

# Утилиты
clean: ## Очистить Docker ресурсы
	@echo "$(RED)🧹 Очищаем Docker ресурсы...$(NC)"
	docker-compose -f $(COMPOSE_FILE) down -v --remove-orphans
	docker-compose -f $(COMPOSE_DEV_FILE) down -v --remove-orphans
	docker system prune -f

clean-all: ## Очистить все Docker ресурсы (включая образы)
	@echo "$(RED)🧹 Очищаем все Docker ресурсы...$(NC)"
	docker-compose -f $(COMPOSE_FILE) down -v --remove-orphans --rmi all
	docker-compose -f $(COMPOSE_DEV_FILE) down -v --remove-orphans --rmi all
	docker system prune -af

# База данных
db-migrate: ## Запустить миграции базы данных
	@echo "$(GREEN)🗄️ Запускаем миграции базы данных...$(NC)"
	docker-compose -f $(COMPOSE_FILE) exec app npm run typeorm migration:run

db-reset: ## Сбросить базу данных
	@echo "$(RED)🗄️ Сбрасываем базу данных...$(NC)"
	docker-compose -f $(COMPOSE_FILE) exec postgres psql -U $(PG_USER) -d $(PG_DB) -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"

# Мониторинг
health: ## Проверить здоровье сервисов
	@echo "$(GREEN)🏥 Проверяем здоровье сервисов...$(NC)"
	@curl -s http://localhost:3001/admin/health | jq . || echo "Admin API недоступен"
	@curl -s http://localhost:3000/api/message -H "Authorization: Bearer $(WEB_API_TOKEN)" -X POST -d '{"userId":"test","message":"health"}' || echo "Web API недоступен"

# Бэкап
backup: ## Создать бэкап базы данных
	@echo "$(GREEN)💾 Создаем бэкап базы данных...$(NC)"
	docker-compose -f $(COMPOSE_FILE) exec postgres pg_dump -U $(PG_USER) $(PG_DB) > backup_$(shell date +%Y%m%d_%H%M%S).sql

# Обновление
update: ## Обновить и перезапустить сервисы
	@echo "$(GREEN)🔄 Обновляем сервисы...$(NC)"
	docker-compose -f $(COMPOSE_FILE) pull
	docker-compose -f $(COMPOSE_FILE) build --no-cache
	docker-compose -f $(COMPOSE_FILE) up -d

# По умолчанию показываем помощь
.DEFAULT_GOAL := help
