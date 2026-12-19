# Gestión de Restaurante · Pedidos en tiempo real

App web para manejar los pedidos de un restaurante de punta a punta, con tres pantallas que se actualizan solas:

- **Cliente:** ve el menú, arma el pedido y sigue en vivo en qué estado está.
- **Recepción:** acepta o rechaza pedidos, toma pedidos en el mostrador, cobra, entrega y maneja el stock del menú.
- **Cocina:** ve lo que tiene que hacer, lo marca en preparación y lo devuelve a recepción cuando está listo.
- **Admin:** maneja la parte administrativa: proveedores, stock de insumos, recetas, compras, gastos, usuarios, menú y un resumen de ventas y resultados.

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
| Admin | admin@demo.com |

En la pantalla de ingreso hay un botón por cada uno. Para ver el tiempo real, abrí las tres pantallas en pestañas distintas (o una en modo incógnito) y hacé un pedido.

La documentación de la API (Swagger) queda en http://localhost:8080/api/docs.

### En desarrollo, sin Docker

Necesitás Python 3.12+, Node 20+ y un PostgreSQL corriendo.

```bash
# Backend
cd backend
python -m venv .venv
source .venv/bin/activate        # en Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
export DATABASE_URL=postgresql+psycopg://usuario:clave@localhost:5432/restaurante
uvicorn app.main:app --reload    # http://localhost:8000/api/docs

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

Cubren login y límite de intentos, menú, la máquina de estados, permisos por rol, cobros (vuelto, pagos parciales, devoluciones), todo el panel de admin (proveedores, stock, recetas, compras, gastos, resumen y usuarios) y que cada pantalla reciba por WebSocket lo que le corresponde.

GitHub Actions corre los tests con SQLite y con PostgreSQL, y compila el front, en cada push a `main` y en cada pull request.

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

### Panel de administración

- **Resumen:** ingresos por medio de pago, gastos, compras, resultado, ticket promedio, más vendidos y pedidos del período (hoy, últimos 7 días, el mes o fechas a elección, en horario de Mendoza).
- **Stock:** insumos con stock mínimo; los que están por debajo se marcan en rojo. Ajustes manuales (conteo, merma) con historial de movimientos.
- **Recetas:** cada producto puede tener los insumos que usa. Cuando cocina empieza un pedido, se descuentan del stock. También muestra el costo aproximado del plato y el margen.
- **Compras:** compras a proveedores que pasan de pedida a recibida (ahí suman al stock y actualizan el último costo) y se marcan como pagadas. La deuda con cada proveedor se calcula sola.
- **Proveedores, gastos y usuarios:** alta, edición y baja. El admin crea empleados de cualquier rol, les cambia la clave o los desactiva.

El admin también puede hacer todo lo que hace recepción con los pedidos y el menú.

### Tiempo real

Cada pantalla abre un WebSocket en `/api/ws?token=...`. Cuando un pedido cambia, el backend avisa:

- a recepción y al admin, siempre;
- a cocina, si el pedido pasa por su pantalla;
- al cliente, solo si el pedido es suyo.

El admin además recibe los avisos de stock, compras, gastos, proveedores y usuarios, así el resumen y las tablas se actualizan solos sin consultar cada tantos segundos. Si se desactiva a un usuario, se corta su conexión en vivo.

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
    routers/             # auth, menú, pedidos, admin y websocket
    services/
      estados.py         # máquina de estados
      pedidos.py         # reglas del negocio: crear, cambiar estado, cobrar
      tiempo_real.py     # a quién avisar por WebSocket
      admin.py           # stock, compras y resumen
      intentos.py        # límite de intentos de login
    seed.py              # menú y usuarios de ejemplo
    cli.py               # crear empleados
  tests/
frontend/
  src/
    pages/               # Cliente, Recepcion, Cocina, Ingreso y admin/
    components/          # tarjeta de pedido, menú con carrito, cobro, etc.
    hooks/               # usePedidos y el WebSocket compartido
    api/                 # cliente HTTP y tipos
docker-compose.yml
```

## Empleados

Los clientes se registran solos desde la app. Los empleados los crea el admin desde la pestaña Usuarios, o desde la terminal:

```bash
docker compose exec backend python -m app.cli crear-empleado "Laura" laura@mirestaurante.com RECEPCION
```

## Producción

En el `.env` poné `ENTORNO=produccion`, `SEED_DEMO=false` y una `JWT_SECRET` de 32 caracteres o más. Con `ENTORNO=produccion` el backend no arranca si falta alguna de esas dos cosas. Creá el primer admin con:

```bash
docker compose exec backend python -m app.cli crear-empleado "Tu nombre" vos@mirestaurante.com ADMIN
```

Seguridad que ya trae:

- Contraseñas con bcrypt y sesiones con JWT.
- Login con límite de intentos: 5 fallos por cuenta o 20 por IP en 10 minutos bloquean temporalmente.
- Cada rol solo ve y cambia lo que le toca, validado en el backend.
- nginx con encabezados de seguridad, gzip y caché para los archivos del front.

## Próximos pasos posibles

- Pasarela de MercadoPago en modo de prueba (Checkout Pro) para que el cliente pague desde la app.
- Migraciones con Alembic en lugar de `create_all`.
- Marcar un producto sin stock automáticamente cuando falta algún insumo de su receta.
- Exportar el resumen y los gastos a Excel.
