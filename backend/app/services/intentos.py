"""Límite de intentos de login para frenar ataques de fuerza bruta.

Cuenta los intentos fallidos por email y por IP en una ventana de tiempo.
Vive en memoria, alcanza para un solo proceso de uvicorn.
"""

import time
from collections import defaultdict, deque

MAX_FALLOS = 5
VENTANA_SEGUNDOS = 10 * 60


class LimiteIntentos:
    def __init__(self, max_fallos: int = MAX_FALLOS, ventana: int = VENTANA_SEGUNDOS) -> None:
        self.max_fallos = max_fallos
        self.ventana = ventana
        self._fallos: dict[str, deque[float]] = defaultdict(deque)

    def _limpiar(self, clave: str, ahora: float) -> deque[float]:
        fallos = self._fallos[clave]
        while fallos and ahora - fallos[0] > self.ventana:
            fallos.popleft()
        return fallos

    def bloqueado(self, *claves: str) -> int:
        """Devuelve cuántos segundos faltan para poder reintentar (0 si no está bloqueado)."""
        ahora = time.monotonic()
        espera = 0
        for clave in claves:
            fallos = self._limpiar(clave, ahora)
            if len(fallos) >= self.max_fallos:
                espera = max(espera, int(self.ventana - (ahora - fallos[0])) + 1)
        return espera

    def fallo(self, *claves: str) -> None:
        ahora = time.monotonic()
        for clave in claves:
            self._fallos[clave].append(ahora)

    def exito(self, *claves: str) -> None:
        for clave in claves:
            self._fallos.pop(clave, None)

    def reiniciar(self) -> None:
        self._fallos.clear()


# Por email: 5 fallos. Por IP: más margen, porque varias personas pueden salir por la misma IP.
limite_por_email = LimiteIntentos(max_fallos=5)
limite_por_ip = LimiteIntentos(max_fallos=20)
