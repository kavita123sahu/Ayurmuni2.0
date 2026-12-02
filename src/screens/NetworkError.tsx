import React from 'react';
import {
    View,
    Text,
    StyleSheet,
    StatusBar,
    ImageBackground,
    Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Images } from '../common/Images';
import { Colors } from '../common/Colors';
import { Fonts } from '../common/Fonts';

interface NetworkErrorProps {
    onGoBack?: () => void;
}

const NetworkError: React.FC<NetworkErrorProps> = ({ onGoBack }) => {
    const insets = useSafeAreaInsets();

    return (
        <View style={styles.container}>
            <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />

            <View
                style={[
                    styles.topSection,
                    { paddingTop: Math.max(insets.top, 24) },
                ]}
            >
                <Image
                    source={Images.networkissue}
                    resizeMode="cover"
                    style={{
                        height: 150,
                        tintColor: Colors.primaryColor,
                        width: 150,
                    }}
                />
            </View>

            <ImageBackground
                source={Images.BackgroundImage}
                style={[
                    styles.bottomSection,
                    { paddingBottom: Math.max(insets.bottom, 24) },
                ]}
            >
                <View style={styles.contentContainer}>
                    <Text style={styles.title}>No Internet Connection</Text>
                    <Text style={styles.description}>
                        We are unable to service your network request as{'\n'}you are currently offline.
                    </Text>
                </View>

                <View style={styles.buttonStyle}>
                    <View style={styles.goBackButton}>
                        <Text style={styles.buttonText}>Go back </Text>
                    </View>
                </View>
            </ImageBackground>
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#ffffff' },
    topSection: {
        flex: 1,
        backgroundColor: '#ffffff',
        justifyContent: 'center',
        alignItems: 'center',
    },
    bottomSection: { minHeight: 400 },
    contentContainer: {
        paddingTop: 48,
        paddingHorizontal: 20,
        alignItems: 'center',
    },
    title: {
        fontSize: 22,
        fontFamily: Fonts.PoppinsMedium,
        color: Colors.textColor,
        marginBottom: 16,
        textAlign: 'center',
    },
    description: {
        fontSize: 14,
        color: Colors.textColor,
        textAlign: 'center',
        lineHeight: 18,
        marginBottom: 40,
        maxWidth: 400,
    },
    buttonStyle: {
        borderRadius: 10,
        marginTop: 24,
        paddingHorizontal: 20,
        paddingBottom: 12,
    },
    goBackButton: {
        backgroundColor: '#ffffff',
        paddingVertical: 14,
        paddingHorizontal: 20,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.15,
        shadowRadius: 6,
        elevation: 5,
    },
    buttonText: {
        fontSize: 14,
        fontFamily: Fonts.PoppinsSemiBold,
        color: Colors.primaryColor,
    },
});

export default NetworkError;
