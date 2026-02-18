#!/bin/bash
# Скрипт для проверки race condition при параллельном "Взять в работу"
# Использование: bash race_test.sh
# Предварительно: сервер должен быть запущен на http://localhost:3000

BASE="http://localhost:3000"

echo "=== Тест гонки: параллельное «Взять в работу» ==="
echo ""

# 1. Авторизация диспетчера
echo "1. Авторизация диспетчера..."
DISP_COOKIE=$(mktemp)
curl -s -c "$DISP_COOKIE" -X POST "$BASE/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"dispatcher","password":"password"}' > /dev/null

# 2. Создание заявки
echo "2. Создание заявки..."
CREATE_RESULT=$(curl -s -b "$DISP_COOKIE" -X POST "$BASE/api/requests" \
  -H "Content-Type: application/json" \
  -d '{"clientName":"Тест Гонки","phone":"+7 999 000 00 00","address":"ул. Тестовая 1","problemText":"Проверка race condition"}')

REQUEST_ID=$(echo "$CREATE_RESULT" | grep -o '"id":[0-9]*' | head -1 | cut -d':' -f2)

if [ -z "$REQUEST_ID" ]; then
  echo "Ошибка: не удалось создать заявку"
  echo "Ответ: $CREATE_RESULT"
  rm -f "$DISP_COOKIE"
  exit 1
fi
echo "   Заявка #$REQUEST_ID создана"

# 3. Назначение мастера
echo "3. Назначение мастера (master1, id=2)..."
curl -s -b "$DISP_COOKIE" -X PATCH "$BASE/api/requests/$REQUEST_ID/assign" \
  -H "Content-Type: application/json" \
  -d '{"masterId":2}' > /dev/null
echo "   Мастер назначен"

# 4. Авторизация двух сессий мастера
echo "4. Авторизация мастера в двух сессиях..."
MASTER_COOKIE1=$(mktemp)
MASTER_COOKIE2=$(mktemp)

curl -s -c "$MASTER_COOKIE1" -X POST "$BASE/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"master1","password":"password"}' > /dev/null

curl -s -c "$MASTER_COOKIE2" -X POST "$BASE/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"master1","password":"password"}' > /dev/null

# 5. Параллельные запросы "Взять в работу"
echo "5. Отправка двух параллельных запросов «Взять в работу»..."
echo ""

RESULT1=$(mktemp)
RESULT2=$(mktemp)

curl -s -w "\nHTTP_CODE:%{http_code}" -b "$MASTER_COOKIE1" -X PATCH "$BASE/api/requests/$REQUEST_ID/take" > "$RESULT1" &
PID1=$!

curl -s -w "\nHTTP_CODE:%{http_code}" -b "$MASTER_COOKIE2" -X PATCH "$BASE/api/requests/$REQUEST_ID/take" > "$RESULT2" &
PID2=$!

wait $PID1 $PID2

CODE1=$(grep "HTTP_CODE:" "$RESULT1" | cut -d':' -f2)
CODE2=$(grep "HTTP_CODE:" "$RESULT2" | cut -d':' -f2)
BODY1=$(sed '/HTTP_CODE:/d' "$RESULT1")
BODY2=$(sed '/HTTP_CODE:/d' "$RESULT2")

echo "   Запрос 1: HTTP $CODE1"
echo "   Ответ: $BODY1"
echo ""
echo "   Запрос 2: HTTP $CODE2"
echo "   Ответ: $BODY2"
echo ""

# 6. Подведение итогов
SUCCESS=0
CONFLICT=0
for CODE in $CODE1 $CODE2; do
  [ "$CODE" = "200" ] && SUCCESS=$((SUCCESS+1))
  [ "$CODE" = "409" ] && CONFLICT=$((CONFLICT+1))
done

echo "=== Итог: $SUCCESS успешный, $CONFLICT отклонённый ==="

if [ "$SUCCESS" -eq 1 ] && [ "$CONFLICT" -eq 1 ]; then
  echo "✅ Тест пройден! Гонка обработана корректно."
else
  echo "❌ Тест не пройден! Ожидалось: 1 успех + 1 конфликт."
  exit 1
fi

# Очистка
rm -f "$DISP_COOKIE" "$MASTER_COOKIE1" "$MASTER_COOKIE2" "$RESULT1" "$RESULT2"
