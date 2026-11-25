# Rclinic — plataforma

Marcações, gestão da clínica e estúdio de Pilates da Rclinic (Vagos).

- **Plano e fases:** [`docs/PLANO.md`](docs/PLANO.md)
- **Regras do projeto, comandos e decisões:** [`CLAUDE.md`](CLAUDE.md)
- **Criar e ligar contas (Supabase, Vercel, GitHub):** [`docs/GUIA-CONTAS.md`](docs/GUIA-CONTAS.md)
- **Dúvidas legais e fiscais:** [`docs/DUVIDAS-LEGAIS.md`](docs/DUVIDAS-LEGAIS.md)
- **RGPD e fornecedores:** [`docs/RGPD.md`](docs/RGPD.md)
- **Migração do Zappy:** [`docs/MIGRACAO.md`](docs/MIGRACAO.md)

## Arrancar em desenvolvimento

```bash
npm install
cp .env.example .env.local
npm run dev
```

Testes: `npm run check` (rápidos), `npm run test:e2e` (navegador), `npm run db:test`
(base de dados; precisa do Docker e de `npx supabase db start`).
