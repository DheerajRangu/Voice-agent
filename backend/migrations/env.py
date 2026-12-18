from alembic import context
from sqlalchemy import create_engine
from app.db import metadata, url

with create_engine(url).connect() as conn:
    context.configure(connection=conn, target_metadata=metadata)
    with context.begin_transaction():
        context.run_migrations()
