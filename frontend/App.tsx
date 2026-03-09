import { NavigationContainer } from "@react-navigation/native";
import AuthStack from "./src/navigation/AuthStack";
import { ThemeProvider } from "./src/theme/ThemeProvider";
//loads authentication nav flow when the app opens
export default function App(){
  return(
    <ThemeProvider>
      <NavigationContainer>
        <AuthStack/>
      </NavigationContainer>
    </ThemeProvider>
  )
}