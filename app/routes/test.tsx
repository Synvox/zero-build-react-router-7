import {
  Form,
  redirect,
  useLoaderData,
  type ActionFunctionArgs,
} from "react-router";
import { sql } from "../db/sql";

export async function loader() {
  return {
    users: await sql`select * from users`.all<{
      id: number;
      name: string;
    }>(),
  };
}

export async function action({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  const name = formData.get("name") as string;
  if (!name) return new Response("Name is required", { status: 400 });

  await sql`insert into users (name) values (${name})`.exec();
  return redirect("/");
}

export function Component() {
  const { users } = useLoaderData<typeof loader>();

  return (
    <div>
      {users.map((user) => (
        <div key={user.id}>{user.name}</div>
      ))}
      <Form
        action="."
        method="post"
        onSubmit={(e) => {
          const form = e.target as HTMLFormElement;
          requestAnimationFrame(() => {
            form.reset();
          });
        }}
      >
        <input
          type="text"
          name="name"
          className="border border-gray-300 p-2 rounded-md"
        />
        <button type="submit" className="bg-blue-500 text-white p-2 rounded-md">
          Add User
        </button>
      </Form>
    </div>
  );
}
