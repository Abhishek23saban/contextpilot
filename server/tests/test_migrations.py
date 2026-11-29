import os
from pathlib import Path
import subprocess
import sys

from sqlalchemy import create_engine, inspect


def test_migration_upgrade_matches_models_and_can_round_trip(tmp_path):
    environment = dict(os.environ, APP_ENV='test', DATABASE_URL='sqlite:///' + str(tmp_path / 'migrated.db'))
    server = Path(__file__).resolve().parents[1]

    def alembic(*arguments):
        result = subprocess.run(
            [sys.executable, '-m', 'alembic', *arguments], cwd=server, env=environment,
            capture_output=True, text=True,
        )
        assert result.returncode == 0, result.stderr

    alembic('upgrade', 'head')
    alembic('check')
    engine = create_engine(environment['DATABASE_URL'])
    assert set(inspect(engine).get_table_names()) == {
        'alembic_version', 'users', 'login_sessions', 'conversations', 'messages', 'generations',
    }
    alembic('downgrade', 'base')
    assert inspect(engine).get_table_names() == ['alembic_version']
    alembic('upgrade', 'head')
    engine.dispose()
