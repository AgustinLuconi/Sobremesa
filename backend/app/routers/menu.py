from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlmodel import select

from app.models import Categoria, Producto, Rol, Usuario
from app.schemas import CategoriaCrear, CategoriaLeer, ProductoCrear, ProductoEditar, ProductoLeer
from app.security import SessionDep, requiere_rol
from app.services.tiempo_real import gestor

router = APIRouter(tags=["menú"])
Recepcion = Annotated[Usuario, Depends(requiere_rol(Rol.RECEPCION, Rol.ADMIN))]


@router.get("/categorias", response_model=list[CategoriaLeer])
def listar_categorias(session: SessionDep):
    return session.exec(select(Categoria).order_by(Categoria.orden, Categoria.nombre)).all()


@router.post("/categorias", response_model=CategoriaLeer, status_code=status.HTTP_201_CREATED)
def crear_categoria(datos: CategoriaCrear, session: SessionDep, _: Recepcion):
    if session.exec(select(Categoria).where(Categoria.nombre == datos.nombre)).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe esa categoría")
    categoria = Categoria.model_validate(datos)
    session.add(categoria)
    session.commit()
    session.refresh(categoria)
    return categoria


@router.get("/productos", response_model=list[ProductoLeer])
def listar_productos(session: SessionDep, solo_disponibles: bool = False):
    consulta = select(Producto).order_by(Producto.categoria_id, Producto.nombre)
    if solo_disponibles:
        consulta = consulta.where(Producto.disponible)
    return session.exec(consulta).all()


@router.post("/productos", response_model=ProductoLeer, status_code=status.HTTP_201_CREATED)
def crear_producto(datos: ProductoCrear, session: SessionDep, _: Recepcion, tareas: BackgroundTasks):
    if datos.categoria_id is not None and session.get(Categoria, datos.categoria_id) is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "La categoría no existe")
    producto = Producto.model_validate(datos)
    session.add(producto)
    session.commit()
    session.refresh(producto)
    tareas.add_task(gestor.avisar_menu)
    return producto


@router.patch("/productos/{producto_id}", response_model=ProductoLeer)
def editar_producto(producto_id: int, datos: ProductoEditar, session: SessionDep, _: Recepcion,
                    tareas: BackgroundTasks):
    producto = session.get(Producto, producto_id)
    if producto is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "El producto no existe")
    cambios = datos.model_dump(exclude_unset=True)
    if cambios.get("categoria_id") is not None and session.get(Categoria, cambios["categoria_id"]) is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "La categoría no existe")
    producto.sqlmodel_update(cambios)
    session.add(producto)
    session.commit()
    session.refresh(producto)
    tareas.add_task(gestor.avisar_menu)
    return producto
