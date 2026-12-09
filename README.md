# Coworking Space API

Ett API för att boka arbetsplatser och konferensrum. Användare kan registrera sig, logga in och hantera sina egna bokningar. Administratörer kan hantera rum och användare samt se och hantera alla bokningar.

**Publikt API:** https://coworking-space-h41a.onrender.com

Projektet använder JavaScript, Node.js, Express, MongoDB Atlas och Mongoose. Lösenord hashas med bcrypt och skyddade rutter använder JWT. Rumslistan cachas i Redis via Upstash. Socket.IO skickar bokningsnotiser i realtid.

## Kör lokalt

1. Klona repot och öppna projektmappen. Använd Node.js 24.
2. Installera beroenden med `npm ci`. I PowerShell kan du använda `npm.cmd ci`.
3. Skapa en `.env` i projektmappen och fyll i dina egna värden.

   ```dotenv
   PORT=3000
   MONGODB_URI=
   JWT_SECRET=
   UPSTASH_REDIS_REST_URL=
   UPSTASH_REDIS_REST_TOKEN=
   ADMIN_USERNAME=
   ADMIN_PASSWORD=
   ```

   `MONGODB_URI` och `JWT_SECRET` behövs för att starta API:t. Fyll i båda Upstash-värdena för att aktivera Redis-cachen. Adminvariablerna används när du skapar ett adminkonto med seed-scriptet. Håll `.env` utanför Git.

4. Starta API:t med `npm run dev`, eller `npm.cmd run dev` i PowerShell. Den lokala adressen är `http://localhost:3000`.
5. Skapa vid behov ett adminkonto från projektmappen med `node --env-file=.env scripts/seedAdmin.js`. Logga sedan in via `POST /login` för att få adminens token.

## API

Skicka `Content-Type: application/json` för anrop med JSON. För skyddade rutter skickar du `Authorization: Bearer <token>`.

| Metod och rutt         | Åtkomst            | JSON-kropp                       | Svar vid lyckat anrop                                      |
| ---------------------- | ------------------ | -------------------------------- | ---------------------------------------------------------- |
| `POST /register`       | Alla               | `username`, `password`           | `201` med `id`, `username` och `role`                      |
| `POST /login`          | Alla               | `username`, `password`           | `200` med `token`                                          |
| `GET /rooms`           | Admin              | —                                | `200` med en lista över rum                                |
| `POST /rooms`          | Admin              | `name`, `capacity`, `type`       | `201` med det skapade rummet                               |
| `PUT /rooms/:id`       | Admin              | `name`, `capacity`, `type`       | `200` med det uppdaterade rummet                           |
| `DELETE /rooms/:id`    | Admin              | —                                | `204` med tomt svar                                        |
| `GET /users`           | Admin              | —                                | `200` med användarnas `_id`, `username` och `role`         |
| `DELETE /users/:id`    | Admin              | —                                | `204` med tomt svar. Användarens bokningar tas också bort. |
| `GET /bookings`        | Inloggad           | —                                | `200` med egna bokningar. Admin ser alla.                  |
| `POST /bookings`       | Inloggad           | `roomId`, `startTime`, `endTime` | `201` med den skapade bokningen                            |
| `PUT /bookings/:id`    | Ägaren eller admin | `roomId`, `startTime`, `endTime` | `200` med den uppdaterade bokningen                        |
| `DELETE /bookings/:id` | Ägaren eller admin | —                                | `204` med tomt svar                                        |

### Exempel på JSON-kroppar

Registrering och inloggning använder samma fält.

```json
{
  "username": "demo-user",
  "password": "exempellosenord123"
}
```

Så här kan ett rum se ut vid skapande eller uppdatering. `capacity` är ett positivt heltal och `type` är `workspace` eller `conference`.

```json
{
  "name": "Konferensrum 1",
  "capacity": 8,
  "type": "conference"
}
```

När du skapar eller uppdaterar en bokning anger du tiderna i UTC. Byt ut exempelvärdet i `roomId` mot ett befintligt rums `_id`.

```json
{
  "roomId": "67540a1234567890abcdef12",
  "startTime": "2027-01-15T09:00:00.000Z",
  "endTime": "2027-01-15T10:00:00.000Z"
}
```

Servern hämtar bokningens ägare från tokenen när bokningen skapas. Vid uppdatering och radering är `:id` bokningens `_id`.

En bokningskrock ger `409 Conflict`. Ett rum med bokningar kan heller inte raderas och ger `409`. Ogiltiga uppgifter ger `400`, saknad eller ogiltig token ger `401`, otillräcklig behörighet ger `403` och en resurs som saknas ger `404`.

## Realtidsnotiser

Anslut med en **Socket.IO-klient** till `ws://localhost:3000` lokalt eller `wss://coworking-space-h41a.onrender.com` på Render. Skicka bokningsägarens token i headern `Authorization: Bearer <token>`.

Lyssna på `booking:created`, `booking:updated` och `booking:deleted`. Bokningens ägare får notisen även när admin ändrar eller raderar bokningen. Notisen innehåller `bookingId`, `roomId`, `startTime` och `endTime`.

## Cache och loggning

`GET /rooms` cachar rumslistan i Redis i upp till 60 sekunder. När ett rum skapas, ändras eller raderas hämtas en ny lista vid nästa GET-anrop. Svarsheadern `X-Cache` visar `HIT` när listan hämtas från Redis och `MISS` när en tom cache fylls från MongoDB.

Servern loggar metod, sökväg, statuskod och svarstid. API-fel returneras som JSON.
