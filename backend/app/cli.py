"""Comandos de administración.

    python -m app.cli crear-empleado "Nombre" email@local.com RECEPCION
"""

import getpass
import sys

from sqlmodel import Session, select

from app.database import engine, init_db
from app.models import Rol, Usuario
from app.security import hashear_password


def crear_empleado(nombre: str, email: str, rol: str) -> None:
    rol_enum = Rol(rol.upper())
    password = getpass.getpass("Contraseña (mínimo 8 caracteres): ")
    if len(password) < 8:
        sys.exit("La contraseña es muy corta")
    init_db()
    with Session(engine) as session:
        if session.exec(select(Usuario).where(Usuario.email == email.lower())).first():
            sys.exit("Ya existe un usuario con ese email")
        session.add(Usuario(nombre=nombre, email=email.lower(), rol=rol_enum,
                            password_hash=hashear_password(password)))
        session.commit()
    print(f"Listo: {email} creado con rol {rol_enum.value}")


if __name__ == "__main__":
    if len(sys.argv) == 5 and sys.argv[1] == "crear-empleado":
        crear_empleado(*sys.argv[2:])
    else:
        print(__doc__)
        sys.exit(1)
