pub contract UserProfile {

    pub resource Profile {
        pub var nickname: String
        pub var avatarUrl: String

        init(nickname: String, avatarUrl: String) {
            self.nickname = nickname
            self.avatarUrl = avatarUrl
        }

        pub fun update(newNickname: String, newAvatarUrl: String) {
            self.nickname = newNickname
            self.avatarUrl = newAvatarUrl

        }
    }

    pub fun createProfile(nickname: String, avatarUrl: String): @Profile {
        return <-create Profile(nickname: nickname, avatarUrl: avatarUrl)
    }
}
