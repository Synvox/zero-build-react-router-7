import { type Sql } from "../sql";

export async function up(sql: Sql) {
  await sql`
    create table if not exists users (
      id serial primary key,
      name text not null
    );
  `.exec();

  await sql`
    insert into users (name) values ('John');
    insert into users (name) values ('Jane');
    insert into users (name) values ('Jim');
    insert into users (name) values ('Jill');
  `.exec();
}
