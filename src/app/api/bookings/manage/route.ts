import { NextResponse, type NextRequest } from "next/server";
import {
  cancelBookingByClient,
  getBookingByManageToken,
  rescheduleBookingByClient,
  type ClientChangeBlock,
} from "@/lib/data/bookings";
import { manageBookingSchema } from "@/lib/validation";

/**
 * A cliente cancela ou remarca o próprio horário, pelo link que recebeu.
 *
 * A segunda porta de escrita pública do sistema, ao lado de /api/bookings, e
 * com as mesmas regras: o token do corpo é a única credencial, o estúdio e o
 * serviço saem da linha do banco, e remarcar passa pela MESMA revalidação de
 * disponibilidade do painel (`updateBookingSchedule`). O que a cliente não
 * pode escolher aqui: o serviço, o estúdio, outro agendamento.
 */

const BLOCKED_MESSAGES: Record<ClientChangeBlock, string> = {
  status:
    "Este horário não pode mais ser alterado por aqui. Fale com o estúdio pelo WhatsApp.",
  passado: "O horário já começou. Para qualquer mudança, fale com o estúdio pelo WhatsApp.",
};

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const parsed = manageBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
      { status: 400 }
    );
  }

  try {
    const booking = await getBookingByManageToken(parsed.data.token);
    if (!booking) {
      return NextResponse.json({ error: "Agendamento não encontrado" }, { status: 404 });
    }

    const result =
      parsed.data.action === "cancelar"
        ? await cancelBookingByClient(booking)
        : await rescheduleBookingByClient(booking, new Date(parsed.data.startAt));

    if (!result.ok) {
      const message =
        result.error === "conflict"
          ? "Esse horário acabou de ser ocupado. Escolha outro, por favor."
          : result.error === "service_not_found"
            ? "Este serviço não está mais disponível para agendamento online. Fale com o estúdio pelo WhatsApp."
            : BLOCKED_MESSAGES[result.error];
      return NextResponse.json({ error: message, code: result.error }, { status: 409 });
    }

    return NextResponse.json({
      booking: {
        status: result.booking.status,
        startAt: result.booking.start_at,
        endAt: result.booking.end_at,
      },
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      { error: "Não foi possível concluir. Tente novamente." },
      { status: 500 }
    );
  }
}
