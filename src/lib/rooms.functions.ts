import { createServerFn } from "@tanstack/react-start";
import { getSupabaseServerClient } from "./supabase-server";

function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export const createRoom = createServerFn({ method: "POST" })
  .validator(
    (input: {
      episodeId: string;
      animeId: string;
      animeTitle: string;
      episodeTitle?: string;
      poster?: string | null;
      name?: string;
      visibility?: "private" | "public";
    }) => input,
  )
  .handler(async ({ data }) => {
    const supabase = getSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      throw new Error("Harus masuk untuk membuat room nobar");
    }

    let code = generateRoomCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const { data: existing } = await supabase
        .from("rooms")
        .select("id")
        .eq("code", code)
        .maybeSingle();
      if (!existing) break;
      code = generateRoomCode();
    }

    const { data: room, error } = await supabase
      .from("rooms")
      .insert({
        code,
        name: data.name?.trim() || "Nobar Bareng",
        host_id: user.id,
        episode_id: data.episodeId,
        anime_id: data.animeId,
        anime_title: data.animeTitle,
        episode_title: data.episodeTitle ?? null,
        poster: data.poster ?? null,
        visibility: data.visibility ?? "private",
      })
      .select()
      .single();

    if (error) throw new Error(error.message);
    return room;
  });

export const joinRoom = createServerFn({ method: "POST" })
  .validator((input: { code: string }) => input)
  .handler(async ({ data }) => {
    const supabase = getSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      throw new Error("Harus masuk untuk bergabung ke room nobar");
    }

    // Use the find_room_by_code RPC (SECURITY DEFINER) instead of a plain
    // `.from("rooms").select()`. A private room isn't visible to a non-member
    // under RLS, so a first-time joiner's direct select would always return
    // null even for a valid, active room. The RPC only matches on an exact
    // code, so it can't be used to enumerate or list other rooms.
    const { data: room, error: roomError } = await supabase
      .rpc("find_room_by_code", { target_code: data.code.trim().toUpperCase() })
      .maybeSingle();

    if (roomError) throw new Error(roomError.message);
    if (!room) throw new Error("Room tidak ditemukan atau sudah berakhir");

    const { data: banned } = await supabase
      .from("room_bans")
      .select("id")
      .eq("room_id", room.id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (banned) {
      throw new Error("Kamu tidak dapat bergabung ke room ini");
    }

    const { count: currentCount } = await supabase
      .from("room_members")
      .select("id", { count: "exact", head: true })
      .eq("room_id", room.id)
      .is("left_at", null);

    if ((currentCount ?? 0) >= room.max_members) {
      throw new Error("Room sudah penuh");
    }

    // IMPORTANT: this handler runs every time the room page is opened --
    // including by the HOST themselves (the room page unconditionally
    // calls joinRoom on load). A plain upsert() here previously always
    // sent role: "guest", which on conflict OVERWRITES the existing row --
    // silently downgrading the host (or a promoted co_host) back to guest
    // every time they revisited their own room. That's why a genuine host
    // could later get "Hanya host yang dapat mengganti episode": their
    // role in the database had actually been clobbered to "guest" by this
    // very function.
    //
    // Fix: check for an existing membership row first. If one exists,
    // never touch its role -- only refresh online status. Only a
    // brand-new membership gets role: "guest".
    const { data: existingMember, error: existingMemberError } = await supabase
      .from("room_members")
      .select("id, role")
      .eq("room_id", room.id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (existingMemberError) throw new Error(existingMemberError.message);

    if (existingMember) {
      const { error: refreshError } = await supabase
        .from("room_members")
        .update({ is_online: true, left_at: null })
        .eq("id", existingMember.id);
      if (refreshError) throw new Error(refreshError.message);
    } else {
      const { error: insertError } = await supabase.from("room_members").insert({
        room_id: room.id,
        user_id: user.id,
        role: "guest",
        is_online: true,
        left_at: null,
      });
      if (insertError) throw new Error(insertError.message);
    }

    return room;
  });

export const leaveRoom = createServerFn({ method: "POST" })
  .validator((input: { roomId: string }) => input)
  .handler(async ({ data }) => {
    const supabase = getSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) throw new Error("Harus masuk");

    await supabase
      .from("room_members")
      .update({ left_at: new Date().toISOString(), is_online: false })
      .eq("room_id", data.roomId)
      .eq("user_id", user.id);

    return { success: true };
  });

export const getPublicRooms = createServerFn({ method: "GET" }).handler(async () => {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("rooms")
    .select("*")
    .eq("visibility", "public")
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) throw new Error(error.message);
  return data ?? [];
});

export const updateRoomPlayback = createServerFn({ method: "POST" })
  .validator(
    (input: {
      roomId: string;
      isPlaying: boolean;
      lastAction: "play" | "pause" | "seek" | "change_episode" | "ended";
      playbackSeconds?: number;
    }) => input,
  )
  .handler(async ({ data }) => {
    const supabase = getSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) throw new Error("Harus masuk");

    const { data: member, error: memberError } = await supabase
      .from("room_members")
      .select("role")
      .eq("room_id", data.roomId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (memberError) {
      throw new Error(`Gagal memeriksa keanggotaan room: ${memberError.message}`);
    }
    if (!member || (member.role !== "host" && member.role !== "co_host")) {
      throw new Error("Hanya host yang dapat mengontrol aba-aba pemutaran");
    }

    const { error } = await supabase
      .from("rooms")
      .update({
        is_playing: data.isPlaying,
        last_action: data.lastAction,
        playback_seconds: data.playbackSeconds ?? 0,
        last_synced_at: new Date().toISOString(),
      })
      .eq("id", data.roomId);

    if (error) throw new Error(error.message);

    await supabase.from("room_events").insert({
      room_id: data.roomId,
      user_id: user.id,
      kind: data.lastAction,
      payload: { playbackSeconds: data.playbackSeconds ?? 0 },
    });

    return { success: true };
  });

export const sendRoomMessage = createServerFn({ method: "POST" })
  .validator((input: { roomId: string; content: string; replyToId?: string }) => input)
  .handler(async ({ data }) => {
    const supabase = getSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) throw new Error("Harus masuk");

    const content = data.content.trim().slice(0, 500);
    if (!content) throw new Error("Pesan tidak boleh kosong");

    const { data: message, error } = await supabase
      .from("room_messages")
      .insert({
        room_id: data.roomId,
        user_id: user.id,
        content,
        reply_to_id: data.replyToId ?? null,
      })
      .select()
      .single();

    if (error) throw new Error(error.message);
    return message;
  });

export const sendRoomReaction = createServerFn({ method: "POST" })
  .validator((input: { roomId: string; emoji: string; playbackSeconds?: number }) => input)
  .handler(async ({ data }) => {
    const supabase = getSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) throw new Error("Harus masuk");

    const { error } = await supabase.from("room_reactions").insert({
      room_id: data.roomId,
      user_id: user.id,
      emoji: data.emoji,
      playback_seconds: data.playbackSeconds ?? null,
    });

    if (error) throw new Error(error.message);
    return { success: true };
  });

export const kickRoomMember = createServerFn({ method: "POST" })
  .validator((input: { roomId: string; userId: string; ban?: boolean; reason?: string }) => input)
  .handler(async ({ data }) => {
    const supabase = getSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) throw new Error("Harus masuk");

    const { data: room, error: roomError } = await supabase
      .from("rooms")
      .select("host_id")
      .eq("id", data.roomId)
      .maybeSingle();

    if (roomError) throw new Error(`Gagal memeriksa room: ${roomError.message}`);
    if (!room || room.host_id !== user.id) {
      throw new Error("Hanya host yang dapat mengeluarkan anggota");
    }

    await supabase
      .from("room_members")
      .update({ left_at: new Date().toISOString(), is_online: false })
      .eq("room_id", data.roomId)
      .eq("user_id", data.userId);

    if (data.ban) {
      await supabase.from("room_bans").upsert(
        {
          room_id: data.roomId,
          user_id: data.userId,
          banned_by: user.id,
          reason: data.reason ?? null,
        },
        { onConflict: "room_id,user_id" },
      );
    }

    await supabase.from("room_events").insert({
      room_id: data.roomId,
      user_id: user.id,
      kind: data.ban ? "ban" : "kick",
      payload: { targetUserId: data.userId },
    });

    return { success: true };
  });

export const changeRoomEpisode = createServerFn({ method: "POST" })
  .validator(
    (input: {
      roomId: string;
      episodeId: string;
      episodeTitle?: string;
      poster?: string | null;
    }) => input,
  )
  .handler(async ({ data }) => {
    const supabase = getSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) throw new Error("Harus masuk");

    // Use maybeSingle() + check the error explicitly. .single() throws on
    // zero rows AND swallows its own error if you don't destructure it --
    // that previously meant a genuine host could still see "Hanya host
    // yang dapat mengganti episode" whenever this lookup itself failed for
    // any reason (RLS hiccup, network blip, etc.), not just when the role
    // check genuinely failed.
    const { data: member, error: memberError } = await supabase
      .from("room_members")
      .select("role")
      .eq("room_id", data.roomId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (memberError) {
      throw new Error(`Gagal memeriksa keanggotaan room: ${memberError.message}`);
    }
    if (!member) {
      throw new Error("Kamu bukan anggota room ini");
    }
    if (member.role !== "host" && member.role !== "co_host") {
      throw new Error("Hanya host yang dapat mengganti episode");
    }

    // Changing the episode resets playback so everyone starts the new
    // episode from 0 instead of inheriting the old episode's timestamp.
    const { error } = await supabase
      .from("rooms")
      .update({
        episode_id: data.episodeId,
        episode_title: data.episodeTitle ?? null,
        poster: data.poster ?? null,
        is_playing: false,
        playback_seconds: 0,
        last_action: "change_episode",
        last_synced_at: new Date().toISOString(),
      })
      .eq("id", data.roomId);

    if (error) throw new Error(error.message);

    await supabase.from("room_events").insert({
      room_id: data.roomId,
      user_id: user.id,
      kind: "change_episode",
      payload: { episodeId: data.episodeId },
    });

    return { success: true };
  });

export const endRoom = createServerFn({ method: "POST" })
  .validator((input: { roomId: string }) => input)
  .handler(async ({ data }) => {
    const supabase = getSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) throw new Error("Harus masuk");

    const { error } = await supabase
      .from("rooms")
      .update({ is_active: false, ended_at: new Date().toISOString() })
      .eq("id", data.roomId)
      .eq("host_id", user.id);

    if (error) throw new Error(error.message);
    return { success: true };
  });
