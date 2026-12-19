from pydantic_settings import BaseSettings, SettingsConfigDict


CLAVE_JWT_DE_EJEMPLO = "cambiar-esta-clave-en-produccion"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://restaurante:restaurante@localhost:5432/restaurante"
    entorno: str = "desarrollo"  # "produccion" activa los controles de abajo
    jwt_secret: str = CLAVE_JWT_DE_EJEMPLO
    jwt_expire_minutes: int = 60 * 12
    cors_origins: str = "http://localhost:5173"
    seed_demo: bool = True
    zona_horaria: str = "America/Argentina/Mendoza"
    bcrypt_rounds: int = 12  # los tests usan menos para correr rápido
    # Minutos desde que un pedido entra a cocina para marcarlo en amarillo y en rojo
    cocina_amarillo_min: int = 10
    cocina_rojo_min: int = 20

    def validar(self) -> None:
        if not 0 < self.cocina_amarillo_min < self.cocina_rojo_min:
            raise RuntimeError("COCINA_AMARILLO_MIN tiene que ser mayor que 0 y menor que COCINA_ROJO_MIN")
        if self.entorno != "produccion":
            return
        if self.jwt_secret == CLAVE_JWT_DE_EJEMPLO or len(self.jwt_secret) < 32:
            raise RuntimeError("En producción JWT_SECRET tiene que ser una clave propia de 32 caracteres o más")
        if self.seed_demo:
            raise RuntimeError("En producción poné SEED_DEMO=false para no crear los usuarios de prueba")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
