import { parse } from "@foxglove/rosmsg";
import { MessageReader } from "@foxglove/rosmsg2-serialization";
import type { McapIndexedReader } from "@mcap/core";

// ============================================================================
// Schema registry — one cached MessageReader per channel, built from the
// `ros2msg` text embedded in the file. No ROS install, distro-agnostic: the
// parser has no type registry, so custom ars548 types resolve like built-ins
// (tech-notes.md §2, bag-reference.md §3). Build ONCE; never re-parse per msg.
// ============================================================================

export interface SchemaRegistry {
  /** decode one CDR payload for the given channel via its cached reader. */
  decode<T = unknown>(channelId: number, data: Uint8Array): T;
  /** channelId for a topic, or undefined if the topic isn't in the bag. */
  channelIdForTopic(topic: string): number | undefined;
  /** schema name (e.g. "sensor_msgs/msg/Imu") for a channel, or undefined. */
  schemaNameForChannel(channelId: number): string | undefined;
  /** topic for a channel, or undefined. */
  topicForChannel(channelId: number): string | undefined;
}

export function buildSchemaRegistry(reader: McapIndexedReader): SchemaRegistry {
  const readersByChannel = new Map<number, MessageReader>();
  const channelIdByTopic = new Map<string, number>();
  const schemaNameByChannel = new Map<number, string>();
  const topicByChannel = new Map<number, string>();

  for (const [chId, ch] of reader.channelsById) {
    channelIdByTopic.set(ch.topic, chId);
    topicByChannel.set(chId, ch.topic);

    const schema = reader.schemasById.get(ch.schemaId);
    if (!schema) throw new Error(`no schema for channel ${ch.topic} (schemaId ${ch.schemaId})`);
    schemaNameByChannel.set(chId, schema.name);

    // GUARD: this bag is ros2msg + cdr. ros2idl would need @foxglove/omgidl-*.
    if (schema.encoding !== "ros2msg") {
      throw new Error(
        `unsupported schema encoding "${schema.encoding}" on ${ch.topic} (expected "ros2msg")`,
      );
    }
    if (ch.messageEncoding !== "cdr") {
      throw new Error(
        `unsupported message encoding "${ch.messageEncoding}" on ${ch.topic} (expected "cdr")`,
      );
    }

    const text = new TextDecoder().decode(schema.data);
    const defs = parse(text, { ros2: true }); // pure text parser; resolves nested types from the text
    readersByChannel.set(chId, new MessageReader(defs));
  }

  return {
    decode<T = unknown>(channelId: number, data: Uint8Array): T {
      const r = readersByChannel.get(channelId);
      if (!r) throw new Error(`no reader for channel ${channelId}`);
      // data already starts with the 4-byte CDR encapsulation header — pass directly.
      return r.readMessage(data) as T;
    },
    channelIdForTopic: (topic) => channelIdByTopic.get(topic),
    schemaNameForChannel: (channelId) => schemaNameByChannel.get(channelId),
    topicForChannel: (channelId) => topicByChannel.get(channelId),
  };
}
