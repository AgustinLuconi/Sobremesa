from fastapi import APIRouter, HTTPException, status
from sqlmodel import select

from app.models import Rol, Usuario
from app.schemas import Login, Registro, Token, UsuarioLeer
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
def iniciar_sesion(datos: Login, session: SessionDep):
    usuario = session.exec(select(Usuario).where(Usuario.email == datos.email.lower())).first()
    if usuario is None or not usuario.activo or not verificar_password(datos.password, usuario.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email o contraseña incorrectos")
    return Token(access_token=crear_token(usuario), usuario=UsuarioLeer.model_validate(usuario))


@router.get("/yo", response_model=UsuarioLeer)
def quien_soy(usuario: UsuarioActual):
    return usuario
