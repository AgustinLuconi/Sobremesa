# Gestión de Restaurante · Pedidos en tiempo real

App web para manejar los pedidos de un restaurante de punta a punta, con tres pantallas que se actualizan solas:

- **Cliente:** ve el menú, arma el pedido y sigue en vivo en qué estado está.
- **Recepción:** acepta o rechaza pedidos, toma pedidos en el mostrador, cobra, entrega y maneja el stock del menú.
- **Cocina:** ve lo que tiene que hacer, lo marca en preparación y lo devuelve a recepción cuando está listo.

**Stack:** FastAPI + SQLModel + PostgreSQL atrás, React + TypeScript + Tailwind adelante, WebSockets para el tiempo real y Docker Compose para levantar todo.

## Cómo levantarlo

### Con Docker (lo más simple)

```bash
cp .env.example .env   # opcional: cambiá la contraseña y la clave JWT
docker compose up --build
```

Abrí http://localhost:8080. La primera vez se cargan un menú de ejemplo y tres usuarios de prueba, todos con la contraseña `demo1234`:

| Rol | Email |
|---|---|
| Cliente | cliente@demo.com |
| Recepción | recepcion@demo.com |
| Cocina | cocina@demo.com |

En la pantalla de ingreso hay un botón por cada uno. Para ver el tiempo real, abrí las tres pantallas en pestañas distintas (o una en modo incógnito) y hacé un pedido.

La documentación de la API (Swagger) queda en http://localhost:8080/docs si exponés el backend, o en http://localhost:8000/docs en desarrollo.

### En desarrollo, sin Docker

Necesitás Python 3.12+, Node 20+ y un PostgreSQL corriendo.

```bash
# Backend
cd backend
python -m venv .venv
source .venv/bin/activate        # en Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
export DATABASE_URL=postgresql+psycopg://usuario:clave@localhost:5432/restaurante
uvicorn app.main:app --reload    # http://localhost:8000/docs

# Frontend (otra terminal)
cd frontend
npm install
npm run dev                      # http://localhost:5173
```

Vite reenvía `/api` (HTTP y WebSocket) al backend en el puerto 8000.

### Tests

```bash
cd backend
pytest                                         # usa SQLite en memoria, rápido
TEST_DATABASE_URL=postgresql+psycopg://usuario:clave@localhost:5432/restaurante_test pytest
```

Cubren login, menú, la máquina de estados, permisos por rol, cobros (vuelto, pagos parciales, devoluciones) y que cada pantalla reciba por WebSocket lo que le corresponde.

## Cómo funciona

### Estados del pedido

```
            recepción          cocina             cocina          recepción
PENDIENTE ───────────▶ CONFIRMADO ──────▶ EN_PREPARACION ──────▶ LISTO ───────────▶ ENTREGADO
    │                      │
    └──▶ CANCELADO ◀───────┘
   (cliente o recepción)  (solo recepción)
```

- El cliente hace el pedido y queda **PENDIENTE** hasta que recepción lo acepta.
- Cuando recepción toma un pedido en el mostrador, sale directo como **CONFIRMADO** hacia cocina.
- Cocina lo pasa a **EN_PREPARACION** y después a **LISTO**, y ahí vuelve a recepción.
- Recepción lo **ENTREGA**, pero solo si ya está pagado.
- Cada cambio queda guardado en el historial del pedido con quién lo hizo y cuándo.
- Las reglas están en `backend/app/services/estados.py`: qué cambios se pueden hacer y qué rol puede hacer cada uno.

### Pagos

Recepción registra los cobros: efectivo, débito, crédito, transferencia o MercadoPago (cargado a mano). Se aceptan pagos parciales, en efectivo calcula el vuelto, y si se cancela un pedido ya cobrado queda registrada la devolución. El sistema no cobra nada por sí mismo: solo lleva el registro.

### Tiempo real

Cada pantalla abre un WebSocket en `/api/ws?token=...`. Cuando un pedido cambia, el backend avisa:

- a recepción, siempre;
- a cocina, si el pedido pasa por su pantalla;
- al cliente, solo si el pedido es suyo.

Si se corta la conexión, el front reintenta solo y recarga la lista para no perderse nada.

> Los avisos viven en memoria del proceso, así que el backend corre con un solo worker. Para escalar a varios habría que repartir los eventos con Redis o con `LISTEN/NOTIFY` de PostgreSQL.

## Estructura

```
backend/
  app/
    main.py              # arranque de FastAPI
    models.py            # tablas (SQLModel)
    schemas.py           # lo que entra y sale de la API
    security.py          # JWT, bcrypt y permisos por rol
    routers/             # auth, menú, pedidos y websocket
    services/
      estados.py         # máquina de estados
      pedidos.py         # reglas del negocio: crear, cambiar estado, cobrar
      tiempo_real.py     # a quién avisar por WebSocket
    seed.py              # menú y usuarios de ejemplo
    cli.py               # crear empleados
  tests/
frontend/
  src/
    pages/               # Cliente, Recepcion, Cocina, Ingreso
    components/          # tarjeta de pedido, menú con carrito, cobro, etc.
    hooks/               # usePedidos y el WebSocket compartido
    api/                 # cliente HTTP y tipos
docker-compose.yml
```

## Empleados

Los clientes se registran solos desde la app. Los usuarios de recepción y cocina se crean desde el backend:

```bash
docker compose exec backend python -m app.cli crear-empleado "Laura" laura@mirestaurante.com RECEPCION
```

Para producción, poné `SEED_DEMO=false` y una `JWT_SECRET` larga en el `.env`.

## Próximos pasos posibles

- Pasarela de MercadoPago en modo de prueba (Checkout Pro) para que el cliente pague desde la app.
- Migraciones con Alembic en lugar de `create_all`.
- Panel de métricas: ventas del día, tiempos de cocina, productos más pedidos.
