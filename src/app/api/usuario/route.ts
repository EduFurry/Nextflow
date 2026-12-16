import { hash_padrao, verificarSenha } from "@/lib/argon";
import { serializarJson } from "@/lib/helpers";
import { prisma } from "@/lib/prisma"
import { createSession } from "@/lib/session";
import { redirect } from "next/navigation";

export async function GET() { //Função apenas para criar usuario de teste
  const usuario = await prisma.usuarios.create({
    data: {
      nome: "Eduardo",
      email: "edu@gmail.com",
      senha_hash: await hash_padrao("Edu")
    }
  })

  return Response.json({ message: 'deu certo', user: serializarJson(usuario) })
}

export async function POST(request: Request) {
  const body = await request.json();

  
  const user = await prisma.usuarios.findUnique({
    where: { email: body.email.trim() }
  })
  
  if (!user) return Response.json({ erro: "Email ou senha invalida" }, { status: 401 });

  if (!(await verificarSenha(body.senha, user.senha_hash))) return Response.json({ erro: "Email ou senha invalida Senha" }, { status: 401 });
  
  await createSession(user.id);

  redirect("/dashboard");
}