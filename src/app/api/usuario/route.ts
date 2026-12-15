import { hash_padrao } from "@/lib/argon";
import { serializarJson } from "@/lib/helpers";
import { prisma } from "@/lib/prisma"

export async function GET() {
  return Response.json({ message: 'Hello World' })
}

export async function POST(request: Request) {
  const body = await request.json();
  console.log('Recebido:', body);

  const usuario = await prisma.usuarios.create({
    data: {
      nome: body.nome,
      email: body.email,
      senha_hash: await hash_padrao("awdaadq3e3dr3dr3")
    }
  })

  console.log(serializarJson(usuario))

  return Response.json({ message: 'deu certo', user: serializarJson(usuario) })
}