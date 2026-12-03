# Testes de resiliência (Cloud Run)

Derrube um microsserviço, navegue no site para ver como o sistema reage e depois restaure.

```bash
bash infra/resiliencia/derrubar.sh funcionarios     # ou: departamentos | auth
bash infra/resiliencia/restaurar.sh
```

Requer `gcloud` autenticado, `jq` e o Cloud SQL ligado.

> Os scripts alteram a **produção**. Nada volta sozinho: sempre rode o `restaurar.sh` ao
> terminar, inclusive se interromper o `derrubar.sh` no meio.

## Como a falha é simulada

O Cloud Run não permite "parar" um serviço. O `derrubar.sh` aponta todos que chamam o
microsserviço para `localhost:1`, onde nada escuta. Para eles, o serviço está fora do ar.

| Derrubado       | Serviços alterados                     |
| --------------- | -------------------------------------- |
| `funcionarios`  | `api-gateway`, `auth`, `departamentos` |
| `departamentos` | `api-gateway`, `funcionarios`          |
| `auth`          | `api-gateway`                          |

Cada serviço alterado ganha uma revisão nova, o que leva alguns segundos. Na apresentação,
rode o comando um pouco antes e recarregue a página (exceto no teste do `auth`, ver abaixo).

## O que esperar no site

| Derrubado       | Continua funcionando                                                              | Falha ou fica indisponível                                                                                                                                                                     |
| --------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `funcionarios`  | Login; dashboard parcial; telas de departamentos                                  | Números de funcionários no dashboard; tela de funcionários; contagem de funcionários por cargo e departamento; cargo do gestor; nome e cargo do usuário logado                                 |
| `departamentos` | Login; dashboard parcial; lista de funcionários                                   | Números de departamentos no dashboard; telas de departamentos; nomes de departamento e cargo dos funcionários; cadastro e edição de funcionários que dependem de validar departamento ou cargo |
| `auth`          | Para quem já está logado: dashboard, funcionários e departamentos, por até 15 min | Login; renovação do token; perfil, troca de senha e fotos; criação de usuário                                                                                                                  |

Derrubando `funcionarios` **e** `departamentos` juntos, o dashboard responde `503`
("Serviço temporariamente indisponível."). Fora esse caso, derrube um por vez.

### Teste do `auth`

O gateway valida o JWT sozinho, com a chave pública, por isso a sessão sobrevive à queda.

1. Faça login **antes** de derrubar.
2. Rode `derrubar.sh auth`.
3. Navegue pelos menus **sem recarregar a página**: o access token fica só em memória, e um
   F5 exige o `auth` para obter outro, voltando para o login.
4. Em uma aba anônima, mostre que o login falha.

## Mecanismos em ação

- **Retry:** até 3 tentativas, com espera de 0,2 s a 2 s, apenas para erro `UNAVAILABLE` e
  apenas em leituras (repetir uma escrita poderia duplicar dados). Ver
  [grpc-service-config.ts](../../libs/common/src/grpc/grpc-service-config.ts).
- **Timeout:** 25 s do gateway para os microsserviços e 10 s entre microsserviços.
- **Degradação parcial:** o serviço responde com os dados que conseguiu obter.

## Evidências nos logs

Abra o [Explorador de registros](https://console.cloud.google.com/logs/query?project=sd-ufg-2026),
execute a consulta abaixo e ligue o streaming (_Stream logs_) para ver as linhas ao vivo:

```
resource.type="cloud_run_revision"
textPayload:"WARN"
```

Para limitar a alguns serviços, acrescente, por exemplo,
`resource.labels.service_name=("api-gateway" OR "funcionarios")`. Não filtre por
`severity`: os avisos do Nest são texto comum, sem severidade no Cloud Logging.

Procure nos logs de quem **chama** o serviço derrubado, e navegue no site para gerar tráfego.
Mensagens esperadas:

| Serviço         | Mensagem                                                                              |
| --------------- | ------------------------------------------------------------------------------------- |
| `api-gateway`   | `funcionarios indisponível: dashboard sem dados de funcionários`                      |
| `api-gateway`   | `departamentos indisponível: dashboard sem dados de departamentos`                    |
| `api-gateway`   | `Falha ao buscar avatares`                                                            |
| `funcionarios`  | `departamentos indisponível: respondendo sem os nomes`                                |
| `auth`          | `funcionarios indisponível: respondendo sem os dados`                                 |
| `departamentos` | `Falha ao contar funcionários por departamento` / `Falha ao buscar o cargo do gestor` |
