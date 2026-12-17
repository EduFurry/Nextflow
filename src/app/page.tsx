'use client';

export default function Page() {
  const funcao = async () => {
    const res = await fetch('/api/usuario', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome: 'João', email: 'joao@email.com' }),
    });

    const data = await res.json();
    console.log(data);
  };

  return (
    <>
      <h1 className="text-3xl font-bold underline">Hello world!</h1>
      <button type="button" onClick={funcao}>
        {' '}
        clica aqui
      </button>
    </>
  );
}
