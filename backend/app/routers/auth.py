from fastapi import APIRouter, HTTPException, Request, status
from sqlmodel import select

from app.models import Rol, Usuario
from app.schemas import Login, Registro, Token, UsuarioLeer
from app.services.intentos import limite_por_email, limite_por_ip
from app.security import SessionDep, UsuarioActual, crear_token, hashear_password, verificar_password

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/registro", response_model=Token, status_code=status.HTTP_201_CREATED)
def registrarse(datos: Registro, session: SessionDep):
    """Registro de clientes. Los empleados se crean con `python -m app.cli crear-empleado`."""
    email = datos.email.lower()
    if session.exec(select(Usuario).where(Usuario.email == email)).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe una cuenta con ese email")
    usuario = Usuario(nombre=datos.nombre.strip(), email=email,
                      password_hash=hashear_password(datos.password), rol=Rol.CLIENTE)
    session.add(usuario)
    session.commit()
    session.refresh(usuario)
    return Token(access_token=crear_token(usuario), usuario=UsuarioLeer.model_validate(usuario))


@router.post("/login", response_model=Token)
def iniciar_sesion(datos: Login, session: SessionDep, request: Request):
    email = datos.email.lower()
    ip = request.client.host if request.client else "?"
    espera = max(limite_por_email.bloqueado(email), limite_por_ip.bloqueado(ip))
    if espera:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS,
                            f"Demasiados intentos. Probá de nuevo en {espera // 60 + 1} minutos",
                            headers={"Retry-After": str(espera)})
    usuario = session.exec(select(Usuario).where(Usuario.email == email)).first()
    if usuario is None or not usuario.activo or not verificar_password(datos.password, usuario.password_hash):
        limite_por_email.fallo(email)
        limite_por_ip.fallo(ip)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email o contraseña incorrectos")
    limite_por_email.exito(email)
    return Token(access_token=crear_token(usuario), usuario=UsuarioLeer.model_validate(usuario))


@router.get("/yo", response_model=UsuarioLeer)
def quien_soy(usuario: UsuarioActual):
    return usuario
