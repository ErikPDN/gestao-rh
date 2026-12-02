#!/usr/bin/env bash
# Simula a queda de um microsserviço no Cloud Run.
# Uso: derrubar.sh <funcionarios|departamentos|auth>
#
# O Cloud Run não permite "parar" um serviço, então todos que o chamam passam a apontar para
# localhost:1, onde nada escuta: para eles, o serviço está fora do ar.
# Depois de testar, rode restaurar.sh.
set -euo pipefail
source "$(dirname "$0")/../config.sh"

case "${1:-}" in
  funcionarios)  VAR=FUNCIONARIO_GRPC_URL;  CHAMADORES=(api-gateway auth departamentos) ;;
  departamentos) VAR=DEPARTAMENTO_GRPC_URL; CHAMADORES=(api-gateway funcionarios) ;;
  auth)          VAR=AUTH_GRPC_URL;         CHAMADORES=(api-gateway) ;;
  *) echo "Uso: $0 <funcionarios|departamentos|auth>" >&2; exit 1 ;;
esac

for svc in "${CHAMADORES[@]}"; do
  echo "⚠  '$svc' deixa de alcançar '$1'"
  gcloud run services update "$svc" --region "$REGION" --project "$PROJECT" \
    --update-env-vars "$VAR=localhost:1" --quiet
done

echo "'$1' está derrubado. Para voltar: bash $(dirname "$0")/restaurar.sh"
