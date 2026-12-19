import { useEffect } from "react";

/**
 * Pide al navegador que no apague la pantalla mientras la página está abierta (tablet de cocina).
 * Si el navegador no lo soporta, no pasa nada.
 */
export function usePantallaEncendida() {
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let bloqueo: WakeLockSentinel | null = null;
    let activo = true;

    const pedir = async () => {
      try {
        if (activo && document.visibilityState === "visible") bloqueo = await navigator.wakeLock.request("screen");
      } catch {
        /* sin permiso o batería baja */
      }
    };
    // El navegador suelta el bloqueo al cambiar de pestaña: se vuelve a pedir al volver
    const alVolver = () => document.visibilityState === "visible" && void pedir();

    void pedir();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      activo = false;
      document.removeEventListener("visibilitychange", alVolver);
      void bloqueo?.release();
    };
  }, []);
}
