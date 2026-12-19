import pytest
from starlette.websockets import WebSocketDisconnect


def test_token_invalido_cierra_conexion(client):
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/api/ws?token=malo") as ws:
            ws.receive_json()


def test_cada_pantalla_recibe_lo_suyo(client, headers, tokens, productos):
    with client.websocket_connect(f"/api/ws?token={tokens['recepcion']}") as recepcion, \
         client.websocket_connect(f"/api/ws?token={tokens['cocina']}") as cocina, \
         client.websocket_connect(f"/api/ws?token={tokens['cliente']}") as cliente:
        for ws in (recepcion, cocina, cliente):
            assert ws.receive_json()["evento"] == "conectado"

        # El cliente pide: lo ven recepción y el cliente, cocina no
        r = client.post("/api/pedidos", headers=headers["cliente"],
                        json={"items": [{"producto_id": productos["Papas"], "cantidad": 1}]})
        pid = r.json()["id"]
        assert recepcion.receive_json()["evento"] == "pedido_creado"
        assert cliente.receive_json()["pedido"]["id"] == pid

        # Recepción confirma: ahora cocina también se entera
        client.post(f"/api/pedidos/{pid}/estado", headers=headers["recepcion"], json={"estado": "CONFIRMADO"})
        for ws in (recepcion, cocina, cliente):
            mensaje = ws.receive_json()
            assert mensaje["evento"] == "estado_cambiado"
            assert mensaje["pedido"]["estado"] == "CONFIRMADO"

        # Cocina lo termina: recepción ve que está listo para entregar
        client.post(f"/api/pedidos/{pid}/estado", headers=headers["cocina"], json={"estado": "EN_PREPARACION"})
        client.post(f"/api/pedidos/{pid}/estado", headers=headers["cocina"], json={"estado": "LISTO"})
        estados = [recepcion.receive_json()["pedido"]["estado"] for _ in range(2)]
        assert estados == ["EN_PREPARACION", "LISTO"]
        assert cliente.receive_json()["pedido"]["estado"] == "EN_PREPARACION"
        assert cliente.receive_json()["pedido"]["estado"] == "LISTO"

        cocina.send_text("ping")
        # El primer mensaje pendiente de cocina es EN_PREPARACION
        assert cocina.receive_json()["pedido"]["estado"] == "EN_PREPARACION"
