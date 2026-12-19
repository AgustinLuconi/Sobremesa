"""Avisos en tiempo real por WebSocket.

Cada conexión se registra con su usuario y su rol:
- recepción recibe todos los pedidos,
- cocina recibe los pedidos que pasan por su pantalla,
- cada cliente recibe solo los suyos.

Funciona con un solo proceso de uvicorn. Para varios procesos habría que
repartir los eventos con Redis o con LISTEN/NOTIFY de PostgreSQL.
"""

import asyncio
import logging
from dataclasses import dataclass

from fastapi import WebSocket

from app.models import Rol
from app.services.estados import ESTADOS_COCINA

log = logging.getLogger(__name__)


@dataclass(eq=False)
class Conexion:
    websocket: WebSocket
    usuario_id: int
    rol: Rol


class GestorConexiones:
    def __init__(self) -> None:
        self.conexiones: set[Conexion] = set()

    async def conectar(self, conexion: Conexion) -> None:
        self.conexiones.add(conexion)

    def desconectar(self, conexion: Conexion) -> None:
        self.conexiones.discard(conexion)

    async def cerrar_de_usuario(self, usuario_id: int) -> None:
        """Corta las conexiones abiertas de un usuario (por ejemplo, al desactivarlo)."""
        for conexion in [c for c in list(self.conexiones) if c.usuario_id == usuario_id]:
            self.desconectar(conexion)
            try:
                await conexion.websocket.close(code=1008)
            except Exception:  # noqa: BLE001 - la conexión ya puede estar cerrada
                pass

    @staticmethod
    def le_interesa(conexion: Conexion, pedido: dict, estado_anterior: str | None) -> bool:
        if conexion.rol in (Rol.RECEPCION, Rol.ADMIN):
            return True
        if conexion.rol == Rol.COCINA:
            estados = {e.value for e in ESTADOS_COCINA}
            return pedido["estado"] in estados or estado_anterior in estados
        return pedido.get("cliente_id") == conexion.usuario_id

    async def avisar_pedido(self, evento: str, pedido: dict, estado_anterior: str | None = None) -> None:
        mensaje = {"evento": evento, "pedido": pedido, "estado_anterior": estado_anterior}
        destinos = [c for c in list(self.conexiones) if self.le_interesa(c, pedido, estado_anterior)]
        resultados = await asyncio.gather(
            *(c.websocket.send_json(mensaje) for c in destinos), return_exceptions=True
        )
        for conexion, resultado in zip(destinos, resultados):
            if isinstance(resultado, Exception):
                log.info("Se cayó una conexión de %s: %s", conexion.rol.value, resultado)
                self.desconectar(conexion)

    async def avisar_admin(self, evento: str, datos: dict | None = None) -> None:
        """Cambios de la parte administrativa (stock, compras, gastos, proveedores, usuarios)."""
        mensaje = {"evento": evento, "datos": datos or {}}
        destinos = [c for c in list(self.conexiones) if c.rol == Rol.ADMIN]
        await asyncio.gather(*(c.websocket.send_json(mensaje) for c in destinos), return_exceptions=True)

    async def avisar_personal(self, evento: str, datos: dict | None = None) -> None:
        """Cambios de caja y mesas: les interesan a recepción y al admin."""
        mensaje = {"evento": evento, "datos": datos or {}}
        destinos = [c for c in list(self.conexiones) if c.rol in (Rol.RECEPCION, Rol.ADMIN)]
        await asyncio.gather(*(c.websocket.send_json(mensaje) for c in destinos), return_exceptions=True)

    async def avisar_menu(self) -> None:
        mensaje = {"evento": "menu_actualizado"}
        await asyncio.gather(
            *(c.websocket.send_json(mensaje) for c in list(self.conexiones)), return_exceptions=True
        )


gestor = GestorConexiones()
