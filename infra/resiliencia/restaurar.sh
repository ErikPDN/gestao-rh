#!/usr/bin/env bash
# Desfaz o derrubar.sh: devolve o endereço de produção a quem estiver apontando para localhost:1.
# Uso: restaurar.sh
set -euo pipefail
source "$(dirname "$0")/../config.sh"
command -v jq >/dev/null || { echo "Falta o comando: jq" >&2; exit 1; }

PROJECT_NUMBER=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')

for svc in api-gateway auth funcionarios departamentos; do
  config=$(gcloud run services describe "$svc" --region "$REGION" --project "$PROJECT" --format=json)
  quebradas=$(jq -r '.spec.template.spec.containers[0].env[] | select(.value == "localhost:1") | .name' <<<"$config")
  [ -n "$quebradas" ] || continue

  pares=()
  for var in $quebradas; do
    case "$var" in
      FUNCIONARIO_GRPC_URL)  alvo=funcionarios ;;
      DEPARTAMENTO_GRPC_URL) alvo=departamentos ;;
      AUTH_GRPC_URL)         alvo=auth ;;
      *) echo "Variável inesperada em $svc: $var" >&2; exit 1 ;;
    esac
    pares+=("$var=$alvo-$PROJECT_NUMBER.$REGION.run.app:443")   # mesmo formato do deploy.sh
  done

  echo "↩  Restaurando '$svc'"
  gcloud run services update "$svc" --region "$REGION" --project "$PROJECT" \
    --update-env-vars "$(IFS=,; echo "${pares[*]}")" --quiet
done

echo "Todos os serviços estão apontando para os endereços de produção."
