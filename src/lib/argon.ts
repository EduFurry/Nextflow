import * as argon from "argon2";
export async function hash_padrao(senha: string) {
    const config: argon.HashOptions = {
        memoryCost: 131072, // 128 MiB
        timeCost: 4,
        parallelism: 2,
        hashLength: 32,
        type: 2,
    };
    const senhaHash = await argon.hash(senha, config);
    return senhaHash;
}