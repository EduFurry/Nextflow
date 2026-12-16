
import "server-only";

import * as argon from "argon2";

const ARGON_SECRET = process.env.ARGON_SECRET;

if (!ARGON_SECRET) throw new Error("argon não foi configurada.");

export async function hash_padrao(senha: string) {
    const config: argon.HashOptions = {
        memoryCost: 131072, // 128 MiB
        timeCost: 4,
        parallelism: 2,
        hashLength: 32,
        type: 2,
        secret: Buffer.from(ARGON_SECRET, "utf8")
    };
    const senhaHash = await argon.hash(senha, config);
    return senhaHash;
}

export async function verificarSenha(senha:string, senha_hash:string): Promise<boolean> {
   return await argon.verify(senha_hash, senha, {secret: Buffer.from(ARGON_SECRET, "utf8")});
}