from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status
from sqlmodel import Session

from app.database import engine
from app.security import usuario_desde_token
from app.services.tiempo_real import Conexion, gestor

router = APIRouter()


@router.websocket("/ws")
async def tiempo_real(websocket: WebSocket, token: str = ""):
    with Session(engine) as session:
        usuario = usuario_desde_token(token, session)
        datos = (usuario.id, usuario.rol) if usuario else None
    if datos is None:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    await websocket.accept()
    conexion = Conexion(websocket=websocket, usuario_id=datos[0], rol=datos[1])
    await gestor.conectar(conexion)
    await websocket.send_json({"evento": "conectado", "rol": datos[1].value})
    try:
        while True:
            # El cliente puede mandar "ping" para mantener viva la conexión
            mensaje = await websocket.receive_text()
            if mensaje == "ping":
                await websocket.send_json({"evento": "pong"})
    except WebSocketDisconnect:
        pass
    finally:
        gestor.desconectar(conexion)
