package com.bhojanow.user;

import java.util.UUID;

record UserView(UUID id, String name, String email, String role, boolean enabled) {}
