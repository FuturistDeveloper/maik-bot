#!/bin/bash

echo "Waiting for database to be ready..."
sleep 10

echo "Running database migrations..."
npm run migration:run

if [ $? -eq 0 ]; then
    echo "Migrations completed successfully"
else
    echo "Migration failed"
    exit 1
fi
