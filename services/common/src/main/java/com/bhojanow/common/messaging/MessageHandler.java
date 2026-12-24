package com.bhojanow.common.messaging;

/** Each service provides one. It runs in a transaction and never sees the same message twice. */
public interface MessageHandler {
  void handle(Envelope message);
}
