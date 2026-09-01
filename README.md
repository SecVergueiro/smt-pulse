# SMT Pulse

MVP funcional de Indústria 4.0 para uma linha de fabricação de placas: **SMT → SPI → Refusão → AOI → ICT → FCT**. A aplicação cadastra ordens e lotes reais, persiste cada apontamento no PostgreSQL, monta a rastreabilidade e calcula OEE e rejeição sem dados mockados.

## O que é real neste MVP

- A tela **Apontamento** cria uma OP e seu lote no banco.
- O sistema libera as seis etapas na ordem correta e impede saltos.
- Cada confirmação grava resultado, horário, quantidades, rejeições e tempos.
- O dashboard calcula OEE com os registros das últimas 8 horas.
- A rastreabilidade consulta o histórico persistido pelo número do lote.
- Se não houver produção, a interface mostra “sem dados”; não existe fallback fake.

O `seed` cadastra apenas a configuração da linha (etapas e estações). Ele não cria OPs, lotes ou resultados de produção.

## Arquitetura

```text
apps/
  api/  NestJS + Prisma + PostgreSQL + Jest
  web/  Angular: apontamento, dashboard e rastreabilidade
```

O schema principal está em [`apps/api/prisma/schema.prisma`](apps/api/prisma/schema.prisma), e o SQL versionado está na migration [`apps/api/prisma/migrations/20260901130000_init/migration.sql`](apps/api/prisma/migrations/20260901130000_init/migration.sql).

## Como executar

Pré-requisitos: Node.js, npm e Docker Desktop.

Na raiz do projeto:

```bash
npm install --prefix apps/api
npm install --prefix apps/web
docker compose up -d
npm --prefix apps/api run db:migrate
npm --prefix apps/api run db:seed
```

Depois, use dois terminais:

```bash
npm run api
npm run web
```

- Aplicação: `http://localhost:4200`
- API: `http://localhost:3000/api`
- Saúde da API e banco: `http://localhost:3000/api/health`

Comece por **Apontamento**, crie uma OP/lote e registre SMT. A mesma tela indicará SPI como próxima etapa. Ao completar registros, dashboard e rastreabilidade serão atualizados com os dados do PostgreSQL.

## Endpoints

| Método | Rota | Uso |
| --- | --- | --- |
| `GET` | `/api/health` | Saúde da API e conexão com o banco |
| `GET` | `/api/operations/context` | OPs, lotes e próxima etapa disponível |
| `POST` | `/api/production-orders` | Cria uma OP e seu lote |
| `POST` | `/api/stage-results` | Registra o resultado real de uma etapa |
| `GET` | `/api/process-stages` | Configuração da linha |
| `GET` | `/api/batches/:batchNumber/traceability` | Histórico completo do lote |
| `GET` | `/api/oee` | OEE e fatores A × P × Q por estação |
| `GET` | `/api/quality/rejections` | Rejeição em SPI, AOI, ICT e FCT |

## Regra do OEE

- **Disponibilidade:** tempo rodando ÷ tempo planejado.
- **Performance:** ciclo ideal × placas processadas ÷ tempo rodando.
- **Qualidade:** placas boas ÷ placas processadas.
- **OEE:** disponibilidade × performance × qualidade.

Os tempos e quantidades vêm do apontamento feito pelo operador. A tabela `machine_events` já serve como fronteira para, no futuro, receber o mesmo formato automaticamente de um PLC, gateway MQTT ou máquina.

## Testes e build

```bash
npm run test
npm run build
```

Os testes Jest cobrem a fórmula do OEE e validações críticas do apontamento. As constraints e transações do PostgreSQL protegem quantidades, ordem das etapas e consistência entre resultado e evento.

## Nome

**SMT Pulse** comunica a ideia de ler o “pulso” da linha em cada estação. Outras opções seriam **BoardFlow 4.0**, **TraceForge SMT** e **LineSight PCB**.
