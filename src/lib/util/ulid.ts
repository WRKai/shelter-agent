import { ulid } from "ulid";

export function newId(prefix?: string): string {
  const id = ulid();
  return prefix ? `${prefix}_${id}` : id;
}

export function newConvId() {
  return newId("conv");
}
export function newMsgId() {
  return newId("msg");
}
export function newAttachId() {
  return newId("att");
}
export function newSummaryId() {
  return newId("sum");
}
