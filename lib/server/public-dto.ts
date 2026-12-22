import type { RoomDetail, Workstation } from "@/lib/types";

/** Убирает адрес агента мониторинга из пользовательских ответов. */
export function publicWorkstation(workstation: Workstation): Workstation {
  const { api_url: _apiUrl, ...safe } = workstation;
  return safe;
}

export function publicRoomDetail(room: RoomDetail): RoomDetail {
  return {
    ...room,
    workstations: room.workstations.map(publicWorkstation),
  };
}
