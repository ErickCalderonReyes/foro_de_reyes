from pydantic import BaseModel, Field


class ExpedienteIn(BaseModel):
    nombre: str = Field(min_length=3)
    curp: str = Field(min_length=18, max_length=18)
    consultar: bool = False
