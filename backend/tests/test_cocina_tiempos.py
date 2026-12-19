from datetime import timedelta

from sqlmodel import select

from app.models import CambioEstado, EstadoPedido, ahora
from app.services.admin import hoy_local


def preparar(client, headers, productos, minutos_espera, minutos_preparacion):
    """Hace un pedido de mostrador y lo lleva a LISTO, con los tiempos que se indican."""
    r = client.post("/api/pedidos", headers=headers["recepcion"],
                    json={"items": [{"producto_id": productos["Hamburguesa"], "cantidad": 1}], "tipo": "MOSTRADOR"})
    pid = r.json()["id"]
    for estado in ("EN_PREPARACION", "LISTO"):
        assert client.post(f"/api/pedidos/{pid}/estado", headers=headers["cocina"],
                           json={"estado": estado}).status_code == 200
    return pid, minutos_espera, minutos_preparacion


def mover_en_el_tiempo(session, pid, espera, preparacion):
    listo = ahora() - timedelta(minutes=1)
    empezo = listo - timedelta(minutes=preparacion)
    entro = empezo - timedelta(minutes=espera)
    momentos = {EstadoPedido.CONFIRMADO: entro, EstadoPedido.EN_PREPARACION: empezo, EstadoPedido.LISTO: listo}
    for cambio in session.exec(select(CambioEstado).where(CambioEstado.pedido_id == pid)).all():
        cambio.creado_en = momentos[cambio.hacia]
        session.add(cambio)
    session.commit()


def test_umbrales_para_el_personal(client, headers):
    for rol in ("cocina", "recepcion", "admin"):
        r = client.get("/api/cocina/umbrales", headers=headers[rol])
        assert r.json() == {"amarillo_min": 10, "rojo_min": 20}
    assert client.get("/api/cocina/umbrales", headers=headers["cliente"]).status_code == 403


def test_reporte_de_tiempos(client, headers, productos, session):
    for espera, preparacion in ((5, 18), (2, 10), (1, 3)):  # 23 min (rojo), 12 (amarillo), 4 (bien)
        pid, *_ = preparar(client, headers, productos, espera, preparacion)
        mover_en_el_tiempo(session, pid, espera, preparacion)

    # Un pedido que todavía no salió de cocina no cuenta
    client.post("/api/pedidos", headers=headers["recepcion"],
                json={"items": [{"producto_id": productos["Papas"], "cantidad": 1}], "tipo": "MOSTRADOR"})

    params = {"desde": str(hoy_local() - timedelta(days=1)), "hasta": str(hoy_local())}
    assert client.get("/api/admin/reportes/cocina", headers=headers["recepcion"], params=params).status_code == 403
    r = client.get("/api/admin/reportes/cocina", headers=headers["admin"], params=params).json()
    assert r["pedidos"] == 3
    assert r["en_rojo"] == 1
    assert r["en_amarillo"] == 1
    assert r["promedio_total_min"] == 13.0
    assert r["promedio_espera_min"] == 2.7
    assert r["promedio_preparacion_min"] == 10.3
    assert r["mediana_total_min"] == 12.0
    assert r["maximo_total_min"] == 23.0
    assert r["mas_lentos"][0]["total_min"] == 23.0
    assert r["mas_lentos"][0]["detalle"] == "1× Hamburguesa"
    assert r["por_producto"] == [{"nombre": "Hamburguesa", "pedidos": 3, "promedio_min": 13.0}]
    assert sum(h["pedidos"] for h in r["por_hora"]) == 3
    assert r["promedio_retiro_min"] is None  # ninguno se entregó todavía


def test_reporte_sin_pedidos_y_fechas_al_reves(client, headers):
    r = client.get("/api/admin/reportes/cocina", headers=headers["admin"]).json()
    assert r["pedidos"] == 0 and r["promedio_total_min"] is None
    malo = client.get("/api/admin/reportes/cocina", headers=headers["admin"],
                      params={"desde": "2026-12-10", "hasta": "2026-12-01"})
    assert malo.status_code == 422
