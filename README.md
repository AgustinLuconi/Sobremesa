# Gestión de Restaurante · Pedidos en tiempo real

App web para manejar los pedidos de un restaurante de punta a punta, con tres pantallas que se actualizan solas:

- **Cliente:** ve el menú, arma el pedido y sigue en vivo en qué estado está.
- **Recepción:** acepta o rechaza pedidos, toma pedidos en el mostrador, cobra, entrega y maneja el stock del menú.
- **Cocina:** ve lo que tiene que hacer, lo marca en preparación y lo devuelve a recepción cuando está listo.
- **Admin:** maneja la parte administrativa: proveedores, stock de insumos, recetas, compras, gastos, usuarios, menú y un resumen de ventas y resultados.

También trae lo que usan los restaurantes profesionales para controlar la operación: semáforo de tiempos en cocina, caja con cierre de turno, mesas con cuenta abierta, costo real contra teórico con registro de mermas e ingeniería de menú.

**Stack:** FastAPI + SQLModel + PostgreSQL 18 atrás, React + TypeScript + Tailwind adelante, WebSockets para el tiempo real y Docker Compose para levantar todo.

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

#### Si venías usando PostgreSQL 16

La base ahora corre en PostgreSQL 18. Un volumen con datos de la 16 no arranca en la 18 (cambia el formato de los datos y también la carpeta donde la imagen los guarda). Si los datos que tenés son de prueba, lo más simple es borrar el volumen y empezar de cero:

```bash
docker compose down -v   # borra el volumen con los datos de la 16
docker compose up --build
```

Si tenés datos que querés conservar, sacá un respaldo con la versión vieja antes de actualizar y cargalo en la nueva:

```bash
# con el docker-compose.yml anterior (postgres:16) todavía levantado
docker compose exec db pg_dump -U restaurante restaurante > respaldo.sql
docker compose down -v
# ya con postgres:18
docker compose up -d db
docker compose exec -T db psql -U restaurante restaurante < respaldo.sql
docker compose up --build
```

### En desarrollo, sin Docker

Necesitás Python 3.12+, Node 20+ y un PostgreSQL 18 corriendo.

```bash
# Backend
cd backend
python -m venv .venv
source .venv/bin/activate        # en Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
export DATABASE_URL=postgresql+psycopg://usuario:clave@localhost:5432/restaurante
uvicorn app.main:app --reload    # http://localhost:8000/api/docs

# Frontend (otra terminal). Usa pnpm; con Node 22 alcanza con activar corepack una vez
corepack enable
cd frontend
pnpm install
pnpm dev                         # http://localhost:5173
```

El frontend usa **pnpm** como gestor de paquetes. La versión exacta está en `packageManager` de `frontend/package.json` y corepack la baja sola. Para sumar una dependencia: `pnpm add nombre` (o `pnpm add -D nombre` si es solo de desarrollo). No uses `npm install`, porque crearía un `package-lock.json` que no va en el repo.

Vite reenvía `/api` (HTTP y WebSocket) al backend en el puerto 8000.

### Tests

```bash
cd backend
pytest                                         # usa SQLite en memoria, rápido
TEST_DATABASE_URL=postgresql+psycopg://usuario:clave@localhost:5432/restaurante_test pytest
```

Cubren login y límite de intentos, menú, la máquina de estados, permisos por rol, cobros (vuelto, pagos parciales, devoluciones), todo el panel de admin (proveedores, stock, recetas, compras, gastos, resumen y usuarios), tiempos de cocina, caja y arqueo, mermas y costo real, mesas con división de cuenta, ingeniería de menú y que cada pantalla reciba por WebSocket lo que le corresponde.

GitHub Actions corre los tests con SQLite y con PostgreSQL 18, y compila el front, en cada push a `main` y en cada pull request.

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
- Recepción lo **ENTREGA**, pero solo si ya está pagado. Los pedidos de una mesa con cuenta abierta son la excepción: se comen primero y se pagan al final con la cuenta.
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

### Operación del día

- **Tiempos de cocina:** cada pedido en la pantalla de cocina muestra cuántos minutos lleva desde que entró y se pinta de amarillo a los 10 minutos y de rojo a los 20. Los umbrales se cambian con `COCINA_AMARILLO_MIN` y `COCINA_ROJO_MIN`. En Admin → Reportes hay un reporte con el promedio de espera, de preparación y total, cuántos pasaron a amarillo o rojo, los horarios y platos que más demoran y los pedidos más lentos.
- **Caja y cierre de turno:** recepción abre la caja con el fondo de cambio, anota retiros (por ejemplo, un pago al verdulero) e ingresos de cambio, y al cerrar carga el efectivo contado. El sistema calcula cuánto tenía que haber (fondo + cobros en efectivo + ingresos − retiros) y muestra si sobra o falta. El admin ve el historial de turnos. Cobrar con la caja cerrada se permite, pero recepción ve un aviso para abrirla.
- **Mesas:** el admin carga las mesas por zona. Recepción abre una mesa con la cantidad de personas, y cada pedido que se hace para esa mesa (desde recepción o desde la app del cliente) se suma a su cuenta. La cuenta se puede dividir en partes iguales o por lo que consumió cada uno, se cobra en uno o varios pagos con distintos medios, y la mesa se cierra cuando todo está entregado y cobrado.
- **Costo real contra teórico y mermas:** cocina y el admin registran lo que se tira con su motivo (vencimiento, rotura, error de preparación, devolución). El reporte compara lo que dicen las recetas de lo vendido contra lo que realmente bajó el stock (pedidos, mermas y ajustes de inventario), insumo por insumo, con el food cost en % de las ventas.
- **Ingeniería de menú:** clasifica cada plato según cuánto se vende y cuánto deja (método de Kasavana y Smith): estrella, caballo (se vende pero deja poco), enigma (deja pero se vende poco) y perro, con una sugerencia para cada uno.

> Estas funciones solo agregan tablas nuevas, así que en una base que ya existía se crean solas al arrancar el backend, sin tocar los datos que ya había.

### Tiempo real

Cada pantalla abre un WebSocket en `/api/ws?token=...`. Cuando un pedido cambia, el backend avisa:

- a recepción y al admin, siempre;
- a cocina, si el pedido pasa por su pantalla;
- al cliente, solo si el pedido es suyo.

Recepción y el admin reciben además los avisos de caja y mesas. El admin también recibe los de stock, compras, gastos, proveedores y usuarios, así el resumen y las tablas se actualizan solos sin consultar cada tantos segundos. Si se desactiva a un usuario, se corta su conexión en vivo.

Si se corta la conexión, el front reintenta solo y recarga la lista para no perderse nada.

> Los avisos viven en memoria del proceso, así que el backend corre con un solo worker. Para escalar a varios habría que repartir los eventos con Redis o con `LISTEN/NOTIFY` de PostgreSQL.

### Modo claro y oscuro

Todas las pantallas tienen modo claro y oscuro. Se cambia con el botón de sol/luna de la barra de arriba (en el ingreso, arriba a la derecha) y la elección queda guardada en ese navegador.

Si nunca se eligió nada, la app sigue el modo del sistema (celular o compu) y cambia sola si el sistema cambia. La excepción es cocina: arranca en oscuro, porque en la tablet refleja menos y se lee mejor de lejos, pero si en esa tablet se elige claro, queda claro.

En el código, los colores oscuros van con la variante `dark:` de Tailwind al lado de cada color claro. La regla de qué modo usar está en `src/tema/Tema.tsx` y repetida en un script chico de `index.html` que la aplica antes de que cargue React, para que no se vea un parpadeo blanco.

## Estructura

```
backend/
  app/
    main.py              # arranque de FastAPI
    models.py            # tablas (SQLModel)
    schemas.py           # lo que entra y sale de la API
    security.py          # JWT, bcrypt y permisos por rol
    routers/             # auth, menú, pedidos, admin, reportes, operación (caja, mesas, mermas) y websocket
    services/
      estados.py         # máquina de estados
      pedidos.py         # reglas del negocio: crear, cambiar estado, cobrar
      tiempo_real.py     # a quién avisar por WebSocket
      admin.py           # stock, compras y resumen
      cocina.py          # tiempos de cocina
      caja.py            # turnos de caja y arqueo
      mesas.py           # mesas, cuentas, división y cobro
      costos.py          # mermas, costo real contra teórico e ingeniería de menú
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
    tema/                # modo claro y oscuro (botón y elección guardada)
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
