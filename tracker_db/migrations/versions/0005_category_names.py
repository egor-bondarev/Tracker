"""Category names up to 100 characters, unique per user ignoring case.

Categories of one user whose names differ only in case are merged first: the oldest
one stays (with its name), takes the tasks of the others, and stays active if any of
them was active.

Revision ID: 0005_category_names
Revises: 0004_users
Create Date: 2026-11-30
"""
from alembic import op
import sqlalchemy as sa

revision = '0005_category_names'
down_revision = '0004_users'
branch_labels = None
depends_on = None

# The oldest category of each (user, lower(name)) group.
KEEP = '''
    SELECT DISTINCT ON (user_id, lower(name)) id, user_id, lower(name) AS key
    FROM categories ORDER BY user_id, lower(name), id
'''


def upgrade():
    bind = op.get_bind()
    bind.execute(sa.text(f'''
        UPDATE tasks t SET category_id = k.id
        FROM categories c JOIN ({KEEP}) k ON k.user_id = c.user_id AND k.key = lower(c.name)
        WHERE t.category_id = c.id AND c.id <> k.id
    '''))
    bind.execute(sa.text(f'''
        UPDATE categories kept SET archived = false
        FROM ({KEEP}) k
        WHERE kept.id = k.id AND kept.archived AND EXISTS (
            SELECT 1 FROM categories c
            WHERE c.user_id = k.user_id AND lower(c.name) = k.key AND NOT c.archived)
    '''))
    merged = bind.execute(sa.text(f'''
        DELETE FROM categories c USING ({KEEP}) k
        WHERE k.user_id = c.user_id AND k.key = lower(c.name) AND c.id <> k.id
    ''')).rowcount
    if merged:
        print(f'Merged {merged} categories whose names differed only in case.')

    op.drop_constraint('uq_categories_user_id_name', 'categories', type_='unique')
    op.alter_column('categories', 'name', type_=sa.String(length=100),
                    existing_type=sa.String(length=50), existing_nullable=False)
    op.create_index('uq_categories_user_id_lower_name', 'categories',
                    ['user_id', sa.text('lower(name)')], unique=True)


def downgrade():
    # Merged categories stay merged. Names longer than 50 characters are shortened and
    # end with "~<id>", which keeps them unique.
    op.drop_index('uq_categories_user_id_lower_name', table_name='categories')
    op.get_bind().execute(sa.text('''
        UPDATE categories SET name = left(name, 49 - length(id::text)) || '~' || id
        WHERE length(name) > 50
    '''))
    op.alter_column('categories', 'name', type_=sa.String(length=50),
                    existing_type=sa.String(length=100), existing_nullable=False)
    op.create_unique_constraint('uq_categories_user_id_name', 'categories', ['user_id', 'name'])
