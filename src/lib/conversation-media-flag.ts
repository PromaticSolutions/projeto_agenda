/**
 * Guardar as mídias do WhatsApp (fotos, áudios, vídeos, documentos)?
 *
 * DESLIGADO desde 01/12/2026: as mídias de um único estúdio passaram de
 * 1,8 GB no bucket `conversation-media` e estouraram o 1 GB do plano grátis do
 * Supabase — 93% delas de conversas que nunca viraram agendamento (o número
 * do salão é o celular pessoal da dona).
 *
 * Desligado, nada é baixado nem guardado: a conversa mostra "abra o celular
 * para visualizar" no lugar do arquivo, e o botão de recuperar mídias antigas
 * some. O texto das mensagens e a transcrição de áudio do agente de IA (que
 * busca o áudio direto no WhatsApp) continuam funcionando.
 *
 * Fica fora de `conversationMedia.ts` (que é `server-only`) porque o balão da
 * conversa, no navegador, também precisa saber. Religar = trocar para `true`.
 */
export const MEDIA_STORAGE_ENABLED = false;
