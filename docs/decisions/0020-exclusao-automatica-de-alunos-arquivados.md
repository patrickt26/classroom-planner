# ADR 0020 — Exclusão automática de alunos arquivados

## Decisão

Um job diário do pg_cron, às 03h45 UTC, processa os alunos arquivados há mais de 2 anos em todos os espaços. O processamento mantém cada alteração no espaço do aluno e registra a contagem no log do PostgreSQL. O job ignora cadastros bloqueados por outra operação até a próxima execução.

A exclusão automática reutiliza a mesma rotina privada da exclusão a pedido. Isso mantém a remoção dos dados pessoais e pedagógicos e a anonimização dos registros financeiros sob as mesmas regras. A função pública de exclusão a pedido continua exigindo o papel de professora e a confirmação do nome.

A lista de arquivados mostra a data em que o aluno completa dois anos de arquivamento quando ela cai nos próximos 30 dias. Reativar o cadastro antes do processamento cancela a exclusão automática.
